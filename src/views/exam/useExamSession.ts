import { computed, onUnmounted, ref, shallowRef } from 'vue';
import type { PlayedMove } from '../../chess/position';
import type { Topic } from '../../content/types';
import type { IllegalReason, Move } from '../../draughts/types';
import { reasonText } from '../../draughts/ui/reasons';
import { loadTopics } from '../../lessons/catalog';
import { EXAM_PASS, EXAM_SIZE, buildExam, examStatus, examTopics, parseExamId, type ExamRef } from '../../lessons/exam';
import { progressStore, refreshStats } from '../../lib/progress';
import { dayKey, now } from '../../progress/clock';
import { POINTS } from '../../progress/points';
import { recordResult } from '../../progress/service';
import type { ExamRecord, Outcome } from '../../progress/types';
import { loadPack } from '../../puzzles/packs';
import { applyReply, playChess, playDraughts, startRun, type Run, type UserResult } from '../../puzzles/runner';
import type { Puzzle } from '../../puzzles/types';

/** Пауза перед ответом соперника: ученик успевает увидеть свой ход. */
const REPLY_DELAY_MS = 450;
/** Отказ доски, который на экзамене — ошибка: экзамен проверяет именно эти правила. */
const RULE_MISTAKES: readonly (IllegalReason | 'ambiguous')[] = ['must-capture', 'majority'];

export type ExamPhase = 'loading' | 'intro' | 'running' | 'finished' | 'passed' | 'retake' | 'unavailable' | 'error';

/**
 * Экзамен этапа (06 §4.4): 10 задач без подсказок и без названия темы.
 * - Неверный ход — задача не сдана, она уходит в реванш (как в «Задачах дня»), показывается решение.
 * - Начало экзамена сразу записывается несданным: ушли посреди — пересдача завтра, как при провале.
 * - Итог пишется одной записью; сданный впервые экзамен даёт очки POINTS.exam.
 */
export function useExamSession() {
  const phase = ref<ExamPhase>('loading');
  const error = ref('');
  const saveError = ref('');
  const ref_ = shallowRef<ExamRef | null>(null);
  const examTopicList = shallowRef<readonly Topic[]>([]);
  const record = shallowRef<ExamRecord | null>(null);
  const puzzles = shallowRef<readonly Puzzle[]>([]);
  const index = ref(0);
  const run = shallowRef<Run | null>(null);
  const results = ref<Outcome[]>([]);
  const wrongText = ref('');
  const ruleMessage = ref('');
  const replying = ref(false);
  /** Идёт запись начала или итога: кнопки недоступны, повторный тап ничего не делает. */
  const saving = ref(false);

  let id = '';
  /** День начала экзамена: итог пишется тем же днём, даже если экзамен перешёл через полночь. */
  let startDay = '';
  let request = 0;
  let startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writes: Promise<void> = Promise.resolve();

  const puzzle = computed(() => puzzles.value[index.value] ?? null);
  /** Итог текущей задачи уже есть: решена или ошибка. */
  const answered = computed(() => results.value.length > index.value);
  const score = computed(() => results.value.filter((o) => o === 'clean').length);
  const isLast = computed(() => index.value >= puzzles.value.length - 1);

  async function open(examId: string): Promise<void> {
    const mine = ++request;
    stopTimer();
    id = examId;
    phase.value = 'loading';
    error.value = '';
    saveError.value = '';
    results.value = [];
    puzzles.value = [];
    record.value = null;
    run.value = null;
    index.value = 0;
    wrongText.value = '';
    ruleMessage.value = '';
    replying.value = false;
    saving.value = false;
    const parsed = parseExamId(examId);
    ref_.value = parsed;
    try {
      if (!parsed) throw new Error('Такого экзамена нет.');
      const [topics, pack, store] = await Promise.all([loadTopics(), loadPack(parsed.game), progressStore()]);
      const [exams, attempts, rating] = await Promise.all([store.exams(), store.attempts(parsed.game), store.rating(parsed.game)]);
      if (mine !== request) return;
      examTopicList.value = examTopics(topics, examId);
      record.value = exams[examId] ?? null;
      const status = examStatus(record.value ?? undefined, dayKey(now()));
      if (status !== 'open') {
        phase.value = status;
        return;
      }
      const seen = new Set(attempts.map((a) => a.puzzleId));
      puzzles.value = buildExam(examTopicList.value, pack, rating.rating, seen);
      phase.value = puzzles.value.length < EXAM_SIZE ? 'unavailable' : 'intro';
    } catch (e) {
      if (mine !== request) return;
      error.value = e instanceof Error ? e.message : String(e);
      phase.value = 'error';
    }
  }

  function examRecord(day: string, points: number, passed: boolean): ExamRecord {
    return { day, at: now().getTime(), score: points, size: puzzles.value.length, passed };
  }

  /** Запись не легла (экзамен уже сдан, например в другой вкладке) — показываем то, что в хранилище. */
  async function showStored(mine: number, examId: string): Promise<void> {
    const stored = (await (await progressStore()).exams())[examId] ?? null;
    if (mine !== request) return;
    record.value = stored;
    const status = examStatus(stored ?? undefined, dayKey(now()));
    phase.value = status === 'open' ? 'intro' : status;
  }

  /** Начало: запись «не сдан», чтобы уход посреди экзамена не давал пересдать в тот же день. */
  async function start(): Promise<void> {
    if (phase.value !== 'intro' || saving.value) return;
    const mine = request;
    const examId = id;
    saving.value = true;
    startDay = dayKey(now());
    try {
      const written = await (await progressStore()).recordExam(examId, examRecord(startDay, 0, false), 0);
      if (mine !== request) return;
      if (!written) {
        await showStored(mine, examId);
        return;
      }
    } catch (e) {
      if (mine === request) error.value = `Экзамен не начался: ${e instanceof Error ? e.message : String(e)}`;
      return;
    } finally {
      if (mine === request) saving.value = false;
    }
    phase.value = 'running';
    index.value = 0;
    startItem();
  }

  function startItem(): void {
    stopTimer();
    const p = puzzle.value;
    run.value = p ? startRun(p) : null;
    wrongText.value = '';
    ruleMessage.value = '';
    replying.value = false;
    startedAt = Date.now();
  }

  function settle(outcome: Outcome): void {
    const p = puzzle.value;
    if (!p || answered.value) return;
    results.value = [...results.value, outcome];
    const input = { item: { puzzle: p, context: 'exam' as const }, outcome, hintLevel: 0 as const, durationMs: Date.now() - startedAt };
    writes = writes.then(async () => {
      try {
        await recordResult(await progressStore(), input, now());
        saveError.value = '';
      } catch (e) {
        saveError.value = `Не удалось сохранить результат задачи: ${e instanceof Error ? e.message : String(e)}`;
      }
    });
  }

  function onUser(result: UserResult): void {
    ruleMessage.value = '';
    if (result.kind === 'wrong') {
      wrongText.value = `Ход ${result.text} не решает задачу.`;
      settle('failed');
      return;
    }
    run.value = result.run;
    if (result.run.done) settle('clean');
    else if (result.reply) {
      replying.value = true;
      timer = setTimeout(applyPendingReply, REPLY_DELAY_MS);
    }
  }

  function applyPendingReply(): void {
    stopTimer();
    if (!replying.value) return;
    replying.value = false;
    if (run.value) run.value = applyReply(run.value);
  }

  const canPlay = (): boolean => phase.value === 'running' && !answered.value && !replying.value;

  function onChessPlayed(move: PlayedMove): void {
    const r = run.value;
    if (r?.game === 'chess' && canPlay()) onUser(playChess(r, move));
  }

  function onDraughtsPlayed(move: Move): void {
    const r = run.value;
    if (r && r.game !== 'chess' && canPlay()) onUser(playDraughts(r, move));
  }

  function onRejected(reason: IllegalReason | 'ambiguous'): void {
    const r = run.value;
    if (!r || r.game === 'chess' || !canPlay()) return;
    const text = reasonText(reason, r.position.turn);
    if (!RULE_MISTAKES.includes(reason)) {
      ruleMessage.value = text;
      return;
    }
    wrongText.value = `Так ходить нельзя. ${text}`;
    settle('failed');
  }

  async function next(): Promise<void> {
    if (phase.value !== 'running' || !answered.value || saving.value) return;
    if (!isLast.value) {
      index.value += 1;
      startItem();
      return;
    }
    await finish();
  }

  async function finish(): Promise<void> {
    const mine = request;
    const examId = id;
    saving.value = true;
    try {
      await writes;
      if (mine !== request) return;
      const final = examRecord(startDay, score.value, score.value >= EXAM_PASS);
      const written = await (await progressStore()).recordExam(examId, final, POINTS.exam);
      if (mine !== request) return;
      if (!written) {
        await showStored(mine, examId);
        return;
      }
      record.value = final;
      phase.value = 'finished';
      await refreshStats();
    } catch (e) {
      if (mine !== request) return;
      saveError.value = `Не удалось сохранить итог экзамена: ${e instanceof Error ? e.message : String(e)}. Нажмите «Итог экзамена» ещё раз.`;
    } finally {
      if (mine === request) saving.value = false;
    }
  }

  function stopTimer(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  onUnmounted(stopTimer);

  return {
    phase, error, saveError, ref: ref_, topics: examTopicList, record, puzzles, index, puzzle, run, results, wrongText, ruleMessage,
    replying, saving, answered, score, isLast, open, start, next, onChessPlayed, onDraughtsPlayed, onRejected,
  };
}
