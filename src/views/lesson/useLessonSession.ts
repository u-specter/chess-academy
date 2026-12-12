/**
 * Состояние экрана «Урок» (веха M5): шаги, ход ученика, опровержение ошибки, отметка «урок пройден».
 * Логика хода — чистые функции src/lessons/runner.ts; здесь только время, порядок и запись.
 */
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import type { PlayedMove } from '../../chess/position';
import type { Move } from '../../draughts/types';
import { findLesson, type CatalogLesson } from '../../lessons/catalog';
import { applyStepReply, nextStepSquares, playStep, startStep, type StepBoard, type StepRun } from '../../lessons/runner';
import { progressStore, refreshStats } from '../../lib/progress';
import { now } from '../../progress/clock';
import { POINTS } from '../../progress/points';

const REPLY_DELAY_MS = 450;
/** Сколько видно ход ученика перед опровержением. */
const REFUTE_DELAY_MS = 600;

export type Feedback =
  | { readonly kind: 'none' }
  | { readonly kind: 'wrong'; readonly moveText: string }
  | { readonly kind: 'mistake'; readonly moveText: string; readonly replyText: string; readonly text: string }
  | { readonly kind: 'solved' };

export interface Completion {
  /** Очки за это прохождение: 0, если урок уже был пройден раньше. */
  readonly points: number;
}

export function useLessonSession() {
  const status = ref<'loading' | 'ready' | 'error'>('loading');
  const error = ref('');
  const saveError = ref('');
  const entry = shallowRef<CatalogLesson | null>(null);
  const index = ref(0);
  const run = shallowRef<StepRun | null>(null);
  /** Доска поверх шага: ход-ошибка и его опровержение. */
  const shownBoard = shallowRef<StepBoard | null>(null);
  const feedback = shallowRef<Feedback>({ kind: 'none' });
  const replying = ref(false);
  const refuting = ref(false);
  const showMove = ref(false);
  /** Шаги, пройденные в этом заходе (или все, если урок пройден раньше). */
  const solved = ref<ReadonlySet<number>>(new Set());
  const completedBefore = ref(false);
  const completion = shallowRef<Completion | null>(null);
  const saving = ref(false);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let request = 0;

  const steps = computed(() => entry.value?.lesson.steps ?? []);
  const step = computed(() => steps.value[index.value] ?? null);
  const isLast = computed(() => index.value === steps.value.length - 1);
  const board = computed(() => shownBoard.value ?? run.value?.board ?? null);
  /** Дальше можно на шаг, если пройдены все до него. */
  const unlocked = computed(() => {
    let n = 0;
    while (n < steps.value.length && solved.value.has(n)) n += 1;
    return Math.min(n, steps.value.length - 1);
  });
  const stepSolved = computed(() => solved.value.has(index.value));
  const lessonDone = computed(() => completion.value !== null || completedBefore.value);
  const interactive = computed(
    () => Boolean(run.value) && !run.value?.done && !replying.value && !refuting.value && feedback.value.kind !== 'mistake',
  );

  /** Пометки урока видны в начальной позиции шага; «Показать ход» — следующий ход ученика. */
  const marks = computed<Record<string, 'go' | 'hit'>>(() => {
    const r = run.value;
    if (!r || shownBoard.value) return {};
    if (showMove.value && !r.done) return Object.fromEntries(nextStepSquares(r).map((sq) => [sq, 'go' as const]));
    return r.line.length === 0 ? { ...(r.step.marks ?? {}) } : {};
  });

  function stopTimer(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function startCurrent(): void {
    stopTimer();
    const lesson = entry.value?.lesson;
    const s = step.value;
    run.value = lesson && s ? startStep(lesson.game, s) : null;
    shownBoard.value = null;
    feedback.value = { kind: 'none' };
    replying.value = false;
    refuting.value = false;
    showMove.value = false;
    if (run.value?.done) markSolved();
  }

  async function open(id: string): Promise<void> {
    const req = ++request;
    stopTimer();
    status.value = 'loading';
    error.value = '';
    saveError.value = '';
    completion.value = null;
    // Прошлый урок не должен оставаться на экране, пока грузится или не открылся новый.
    entry.value = null;
    run.value = null;
    shownBoard.value = null;
    solved.value = new Set();
    try {
      const found = await findLesson(id);
      if (req !== request) return;
      if ('missing' in found) {
        error.value = found.missing;
        status.value = 'error';
        return;
      }
      const done = await lessonsDone().catch(() => ({}) as Record<string, number>);
      if (req !== request) return;
      entry.value = found;
      completedBefore.value = id in done;
      solved.value = completedBefore.value ? new Set(found.lesson.steps.map((_, i) => i)) : new Set();
      index.value = 0;
      status.value = 'ready';
      startCurrent();
    } catch (e) {
      if (req !== request) return;
      error.value = e instanceof Error ? e.message : String(e);
      status.value = 'error';
    }
  }

  async function lessonsDone(): Promise<Record<string, number>> {
    return (await progressStore()).lessons();
  }

  function goTo(i: number): void {
    if (i < 0 || i >= steps.value.length || i > unlocked.value) return;
    index.value = i;
    startCurrent();
  }

  const next = (): void => goTo(index.value + 1);
  const back = (): void => goTo(index.value - 1);

  function markSolved(): void {
    solved.value = new Set([...solved.value, index.value]);
    feedback.value = { kind: 'solved' };
    if (isLast.value && solved.value.size === steps.value.length) void complete();
  }

  /** Урок пройден: отметка и +20 одной транзакцией; повтор и двойной тап очков не дают. */
  async function complete(): Promise<void> {
    const lesson = entry.value?.lesson;
    if (!lesson || completion.value || saving.value) return;
    const req = request;
    saving.value = true;
    saveError.value = '';
    try {
      const store = await progressStore();
      const first = await store.completeLesson(lesson.id, POINTS.lesson, now().getTime());
      // Пока писали, открыли другой урок: отметка записана верно, но показывать её там не нужно.
      if (req === request) completion.value = { points: first ? POINTS.lesson : 0 };
      await refreshStats().catch(() => undefined);
    } catch (e) {
      if (req === request) saveError.value = `Не удалось сохранить прохождение урока: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      saving.value = false;
    }
  }

  function onResult(result: ReturnType<typeof playStep>): void {
    if (result.kind === 'wrong') {
      feedback.value = { kind: 'wrong', moveText: result.moveText };
      return;
    }
    if (result.kind === 'mistake') {
      feedback.value = { kind: 'mistake', moveText: result.moveText, replyText: result.replyText, text: result.text };
      shownBoard.value = result.after;
      if (result.refuted) {
        refuting.value = true;
        const refuted = result.refuted;
        timer = setTimeout(() => {
          timer = null;
          refuting.value = false;
          shownBoard.value = refuted;
        }, REFUTE_DELAY_MS);
      }
      return;
    }
    feedback.value = { kind: 'none' };
    showMove.value = false;
    run.value = result.run;
    if (result.run.done) markSolved();
    else if (result.reply) scheduleReply();
  }

  function scheduleReply(): void {
    replying.value = true;
    timer = setTimeout(() => {
      timer = null;
      replying.value = false;
      if (!run.value) return;
      run.value = applyStepReply(run.value);
      if (run.value.done) markSolved();
    }, REPLY_DELAY_MS);
  }

  function onChessPlayed(move: PlayedMove): void {
    const r = run.value;
    if (r && interactive.value) onResult(playStep(r, { game: 'chess', move }));
  }

  function onDraughtsPlayed(move: Move): void {
    const r = run.value;
    if (r && r.board.game !== 'chess' && interactive.value) onResult(playStep(r, { game: r.board.game, move }));
  }

  /** После ошибки — снова с начала шага. */
  function retry(): void {
    const keepHint = showMove.value;
    startCurrent();
    showMove.value = keepHint;
  }

  function revealMove(): void {
    if (feedback.value.kind === 'mistake') retry();
    showMove.value = true;
  }

  onUnmounted(() => {
    request += 1;
    stopTimer();
  });

  return {
    status, error, saveError, entry, index, step, steps, run, board, marks, feedback, replying, refuting, showMove,
    solved, unlocked, stepSolved, isLast, lessonDone, completedBefore, completion, interactive,
    open, goTo, next, back, retry, revealMove, onChessPlayed, onDraughtsPlayed,
  };
}
