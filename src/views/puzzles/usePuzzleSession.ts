import { computed, onUnmounted, ref, shallowRef } from 'vue';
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

/** Серия задач одной игры: очередь (реванш + новые), ход решения, подсказки, запись результата. */
export function usePuzzleSession() {
  const game = ref<GameId>('chess');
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
  let startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const item = computed(() => queue.value[index.value] ?? null);
  const solutionShown = computed(() => hintLevel.value === 3);
  const finished = computed(() => Boolean(run.value?.done) || solutionShown.value);

  function startItem(): void {
    stopTimer();
    const current = item.value;
    run.value = current ? startRun(current.puzzle) : null;
    hintLevel.value = 0;
    wrongText.value = '';
    hadWrong.value = false;
    ruleMessage.value = '';
    replying.value = false;
    recorded.value = null;
    startedAt = Date.now();
  }

  async function select(next: GameId): Promise<void> {
    game.value = next;
    status.value = 'loading';
    try {
      const [store, pack] = await Promise.all([progressStore(), loadPack(next)]);
      if (game.value !== next) return;
      queue.value = await buildQueue(store, pack, next, now(), QUEUE_SIZE);
      index.value = 0;
      results.value = [];
      status.value = queue.value.length ? 'ready' : 'empty';
      startItem();
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      status.value = 'error';
    }
  }

  function onUser(result: UserResult): void {
    ruleMessage.value = '';
    if (result.kind === 'wrong') {
      wrongText.value = result.text;
      hadWrong.value = true;
      return;
    }
    wrongText.value = '';
    run.value = result.run;
    if (result.run.done) void finish();
    else if (result.reply) scheduleReply();
  }

  function scheduleReply(): void {
    replying.value = true;
    timer = setTimeout(() => {
      timer = null;
      replying.value = false;
      if (run.value) run.value = applyReply(run.value);
    }, REPLY_DELAY_MS);
  }

  function onChessPlayed(move: PlayedMove): void {
    const r = run.value;
    if (r?.game === 'chess' && !finished.value) onUser(playChess(r, move));
  }

  function onDraughtsPlayed(move: Move): void {
    const r = run.value;
    if (r && r.game !== 'chess' && !finished.value) onUser(playDraughts(r, move));
  }

  function onRejected(reason: IllegalReason | 'ambiguous'): void {
    const r = run.value;
    if (r && r.game !== 'chess') ruleMessage.value = reasonText(reason, r.position.turn);
  }

  function hint(): void {
    if (finished.value) return;
    hintLevel.value = hintLevel.value === 0 ? 1 : 2;
  }

  function showSolution(): void {
    if (finished.value) return;
    stopTimer();
    replying.value = false;
    hintLevel.value = 3;
    void finish();
  }

  function outcomeNow(): Outcome {
    if (hadWrong.value || hintLevel.value === 3) return 'failed';
    return hintLevel.value > 0 ? 'hinted' : 'clean';
  }

  async function finish(outcome: Outcome = outcomeNow()): Promise<void> {
    const current = item.value;
    if (!current || recorded.value) return;
    recorded.value = { outcome, points: 0, cleared: false };
    results.value = [...results.value, outcome];
    try {
      const store = await progressStore();
      const r = await recordResult(store, { item: current, outcome, hintLevel: hintLevel.value, durationMs: Date.now() - startedAt }, now());
      recorded.value = { outcome, points: r.points, cleared: r.cleared };
      await refreshStats();
    } catch (e) {
      error.value = `Не удалось сохранить результат: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function next(): Promise<void> {
    // Ушли, ошибившись или открыв подсказку, — задача считается нерешённой и уходит в реванш.
    if (!recorded.value && (hadWrong.value || hintLevel.value > 0)) await finish('failed');
    if (index.value + 1 >= queue.value.length) {
      stopTimer();
      status.value = 'finished';
      return;
    }
    index.value += 1;
    startItem();
  }

  function stopTimer(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  onUnmounted(stopTimer);

  return {
    game, status, error, queue, index, item, run, hintLevel, wrongText, ruleMessage, replying, recorded, results,
    finished, solutionShown, select, next, hint, showSolution, onChessPlayed, onDraughtsPlayed, onRejected,
  };
}
