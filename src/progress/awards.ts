/**
 * Награды за учебные вехи (веха M7, экран «Прогресс»). Список — решение по умолчанию до ответа владельца (Q21).
 * Награды не хранятся: каждая выводится из попыток, уроков, экзаменов и карточек реванша,
 * поэтому файл экспорта и импорт их не касаются.
 */
import { weekStart } from './activity';
import { longestStreak } from './insights';
import type { Attempt, DayKey, ExamRecord, ReviewCard } from './types';

export type AwardIcon = 'pawn' | 'bishop' | 'queen' | 'king' | 'rook' | 'flame' | 'check';
export type AwardColor = 'yellow' | 'orange';

export interface Award {
  readonly id: string;
  readonly title: string;
  readonly icon: AwardIcon;
  /** Цвет полученной награды; закрытая всегда серая. */
  readonly color: AwardColor;
  readonly earned: boolean;
}

export interface AwardInput {
  readonly attempts: readonly Attempt[];
  readonly lessons: Readonly<Record<string, number>>;
  readonly exams: Readonly<Record<string, ExamRecord>>;
  readonly cards: readonly ReviewCard[];
  /** Учебные дни (activeDays). */
  readonly active: readonly DayKey[];
  readonly weekGoal: number;
}

const CLEAN_RUN = 10;

/** Самый длинный ряд задач подряд, решённых с первого раза (по времени, все игры и режимы). */
export function longestCleanRun(attempts: readonly Attempt[]): number {
  const ordered = [...attempts].sort((a, b) => a.at - b.at);
  return ordered.reduce((acc, a) => {
    const run = a.outcome === 'clean' ? acc.run + 1 : 0;
    return { run, best: Math.max(acc.best, run) };
  }, { run: 0, best: 0 }).best;
}

/** Была ли неделя (с понедельника), в которой учебных дней не меньше цели. */
export function weekGoalEverReached(active: readonly DayKey[], goal: number): boolean {
  const perWeek = new Map<DayKey, Set<DayKey>>();
  for (const d of active) {
    const w = weekStart(d);
    perWeek.set(w, (perWeek.get(w) ?? new Set<DayKey>()).add(d));
  }
  return [...perWeek.values()].some((days) => days.size >= goal);
}

/** Сдан ли экзамен этапа `stage` хотя бы в одной игре и круге: id вида «chess.c1.s0». */
function stagePassed(exams: Readonly<Record<string, ExamRecord>>, stage: number): boolean {
  return Object.entries(exams).some(([id, r]) => r.passed && id.endsWith(`.s${stage}`));
}

/** Награды в постоянном порядке; на экране полученные стоят первыми. */
export function awards(input: AwardInput): Award[] {
  const streak = longestStreak(input.active);
  return [
    { id: 'first-lesson', title: 'Первый урок', icon: 'pawn', color: 'yellow', earned: Object.keys(input.lessons).length > 0 },
    { id: 'first-clean', title: 'Задача с первого раза', icon: 'bishop', color: 'yellow', earned: input.attempts.some((a) => a.outcome === 'clean') },
    { id: 'streak-3', title: 'Серия 3 дня', icon: 'flame', color: 'orange', earned: streak >= 3 },
    { id: 'streak-7', title: 'Серия 7 дней', icon: 'flame', color: 'orange', earned: streak >= 7 },
    { id: 'clean-10', title: '10 задач без ошибок', icon: 'queen', color: 'yellow', earned: longestCleanRun(input.attempts) >= CLEAN_RUN },
    { id: 'revanche', title: 'Реванш отыгран', icon: 'rook', color: 'yellow', earned: input.cards.some((c) => c.status === 'cleared') },
    { id: 'week-goal', title: 'Цель недели', icon: 'check', color: 'orange', earned: weekGoalEverReached(input.active, input.weekGoal) },
    { id: 'exam-rules', title: 'Экзамен по правилам', icon: 'king', color: 'yellow', earned: stagePassed(input.exams, 0) },
    { id: 'exam-tactics', title: 'Экзамен по тактике', icon: 'king', color: 'yellow', earned: stagePassed(input.exams, 1) },
  ];
}
