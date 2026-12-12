import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import type { PlayedMove } from '../../chess/position';
import type { IllegalReason, Move } from '../../draughts/types';
import { reasonText } from '../../draughts/ui/reasons';
import { progressStore, refreshStats } from '../../lib/progress';
import { now } from '../../progress/clock';
import { buildQueue, recordResult, type QueueItem } from '../../progress/service';
import type { HintLevel, Outcome } from '../../progress/types';
import { loadPack } from '../../puzzles/packs';
import { applyReply, playChess, playDraughts, startRun, type Run, type UserResult } from '../../puzzles/runner';
import type { GameId } from '../../puzzles/types';

/** Пауза перед ответом соперника: ученик успевает увидеть свой ход. */
const REPLY_DELAY_MS = 450;
const QUEUE_SIZE = 10;

export type SessionStatus = 'loading' | 'ready' | 'finished' | 'empty' | 'error';

/** Итог задачи после записи в прогресс. */
export interface Recorded {
  readonly outcome: Outcome;
  readonly points: number;
  readonly cleared: boolean;
}

/**
 * Серия задач одной игры: очередь (реванш + новые), ход решения, подсказки, запись результата.
 *
 * Правила записи (06 §4.1, §4.5):
 * - неверный ход или открытое решение — провал, он записывается сразу, чтобы его не потерять при уходе;
 * - подсказка без решения записывается провалом, когда ученик уходит с задачи (следующая, другая игра,
 *   другой экран, закрытие страницы). Свернуть приложение — не уход: вернувшись, задачу можно решить;
 * - каждая задача записывается один раз; записи идут строго по очереди.
 */
export function usePuzzleSession() {
  const game = ref<GameId>('chess');
  /** Подборка по теме урока: только эти мотивы. Пусто — все задачи игры. */
  const motifs = ref<readonly string[]>([]);
  const status = ref<SessionStatus>('loading');
  const error = ref('');
  const queue = shallowRef<readonly QueueItem[]>([]);
  const index = ref(0);
  const run = shallowRef<Run | null>(null);
  const hintLevel = ref<HintLevel>(0);
  const wrongText = ref('');
  const hadWrong = ref(false);
  const ruleMessage = ref('');
  const replying = ref(false);
  const recorded = shallowRef<Recorded | null>(null);
  const results = ref<Outcome[]>([]);
  const busy = ref(false);
  /** Ошибка сохранения: живёт до следующей удачной записи, не зависит от текущей задачи. */
  const saveError = ref('');

  /** Номер текущей задачи в сессии: защищает от ответов, пришедших после ухода с задачи. */
  let seq = 0;
  const recordedSeqs = new Set<number>();
  let writes: Promise<void> = Promise.resolve();
  let request = 0;
  let startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const item = computed(() => queue.value[index.value] ?? null);
  const solutionShown = computed(() => hintLevel.value === 3);
  const finished = computed(() => Boolean(run.value?.done) || solutionShown.value);

  function startItem(): void {
    stopTimer();
    seq += 1;
    const current = item.value;
    run.value = current ? startRun(current.puzzle) : null;
    hintLevel.value = 0;
    wrongText.value = '';
    hadWrong.value = false;
    ruleMessage.value = '';
    replying.value = false;
    recorded.value = null;
    error.value = '';
    startedAt = Date.now();
  }

  async function select(next: GameId, only: readonly string[] = []): Promise<void> {
    abandon();
    const id = ++request;
    game.value = next;
    motifs.value = only;
    status.value = 'loading';
    error.value = '';
    try {
      const [store, pack] = await Promise.all([progressStore(), loadPack(next)]);
      await writes;
      const pool = only.length ? pack.filter((p) => only.includes(p.motif)) : pack;
      const built = await buildQueue(store, pool, next, now(), QUEUE_SIZE);
      if (id !== request) return;
      queue.value = built;
      index.value = 0;
      results.value = [];
      status.value = built.length ? 'ready' : 'empty';
      startItem();
    } catch (e) {
      if (id !== request) return;
      error.value = e instanceof Error ? e.message : String(e);
      status.value = 'error';
    }
  }

  function onUser(result: UserResult): void {
    ruleMessage.value = '';
    if (result.kind === 'wrong') {
      wrongText.value = result.text;
      hadWrong.value = true;
      // Пишем сразу, чтобы провал не потерялся при уходе; уровень подсказки и время — на момент ошибки.
      record('failed');
      return;
    }
    wrongText.value = '';
    run.value = result.run;
    if (result.run.done) record(outcomeNow());
    else if (result.reply) scheduleReply();
  }

  function scheduleReply(): void {
    replying.value = true;
    timer = setTimeout(applyPendingReply, REPLY_DELAY_MS);
  }

  function applyPendingReply(): void {
    stopTimer();
    if (!replying.value) return;
    replying.value = false;
    if (run.value) run.value = applyReply(run.value);
  }

  function onChessPlayed(move: PlayedMove): void {
    const r = run.value;
    if (r?.game === 'chess' && !finished.value && !replying.value) onUser(playChess(r, move));
  }

  function onDraughtsPlayed(move: Move): void {
    const r = run.value;
    if (r && r.game !== 'chess' && !finished.value && !replying.value) onUser(playDraughts(r, move));
  }

  function onRejected(reason: IllegalReason | 'ambiguous'): void {
    const r = run.value;
    if (r && r.game !== 'chess') ruleMessage.value = reasonText(reason, r.position.turn);
  }

  function hint(): void {
    if (finished.value || replying.value) return;
    // Свежее событие важнее старого сообщения «Не то»: на экране и у диктора — подсказка.
    wrongText.value = '';
    ruleMessage.value = '';
    hintLevel.value = hintLevel.value === 0 ? 1 : 2;
  }

  function showSolution(): void {
    if (finished.value) return;
    // Ответ соперника, который ещё не показан, сначала доигрываем — решение начинается с хода ученика.
    applyPendingReply();
    hintLevel.value = 3;
    record('failed');
  }

  function outcomeNow(): Outcome {
    if (hadWrong.value || hintLevel.value === 3) return 'failed';
    return hintLevel.value > 0 ? 'hinted' : 'clean';
  }

  /** Записать итог текущей задачи (один раз). Записи выстраиваются в очередь. */
  function record(outcome: Outcome): void {
    const current = item.value;
    const mine = seq;
    if (!current || recordedSeqs.has(mine)) return;
    recordedSeqs.add(mine);
    recorded.value = { outcome, points: 0, cleared: false };
    results.value = [...results.value, outcome];
    const input = { item: current, outcome, hintLevel: hintLevel.value, durationMs: Date.now() - startedAt };
    writes = writes.then(async () => {
      try {
        const store = await progressStore();
        const r = await recordResult(store, input, now());
        saveError.value = '';
        if (mine === seq) recorded.value = { outcome, points: r.points, cleared: r.cleared };
        await refreshStats();
      } catch (e) {
        saveError.value = `Не удалось сохранить результат задачи: ${e instanceof Error ? e.message : String(e)}`;
      }
    });
  }

  /** Уход с задачи: открытая подсказка без решения — провал (06 §4.5). */
  function abandon(): void {
    if (run.value && !recordedSeqs.has(seq) && hintLevel.value > 0) record('failed');
  }

  async function next(): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      abandon();
      const target = index.value + 1;
      if (target >= queue.value.length) {
        stopTimer();
        const id = request;
        await writes;
        // Пока шла запись, ученик мог выбрать другую игру — тогда итог старой серии не показываем.
        if (id === request && status.value === 'ready') status.value = 'finished';
        return;
      }
      index.value = target;
      startItem();
    } finally {
      busy.value = false;
    }
  }

  function stopTimer(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  // Закрытие или перезагрузка страницы — уход с задачи (pagehide, а не visibilitychange: свернуть ≠ уйти).
  onMounted(() => window.addEventListener('pagehide', abandon));
  onUnmounted(() => {
    window.removeEventListener('pagehide', abandon);
    abandon();
    stopTimer();
  });

  return {
    game, status, error, saveError, queue, index, item, run, hintLevel, wrongText, ruleMessage, replying, recorded, results, busy,
    finished, solutionShown, select, motifs, next, hint, showSolution, onChessPlayed, onDraughtsPlayed, onRejected,
    /** Для тестов: дождаться окончания всех записей. */
    settled: (): Promise<void> => writes,
  };
}
