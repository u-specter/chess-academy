/**
 * Экран «Сегодня» (Main.dc.html): какой этап показывать на пути и что сделано за день.
 * Путь — темы одного этапа из карты курса и его экзамен.
 */
import type { Attempt, DayKey, ReviewCard } from '../progress/types';
import { isDue } from '../progress/revanche';
import { MAX_REVANCHES_PER_DAY } from '../progress/service';
import { dayKey } from '../progress/clock';
import type { GameId } from '../puzzles/types';
import type { CourseCircle, CourseMap, CourseStage } from './course';

export interface TodayStage {
  readonly circle: CourseCircle;
  readonly stage: CourseStage;
}

/** Этап закрыт сданным экзаменом; без экзамена — когда пройдены все темы. */
const isFinished = (s: CourseStage): boolean => (s.exam ? s.exam.status === 'passed' : s.nodes.every((n) => n.state === 'done'));

/**
 * Этап на пути: где тема «сейчас»; если её нет — первый этап, где ещё есть что делать
 * (тема готовится или экзамен не сдан); всё пройдено — последний этап с темами.
 */
export function currentStage(map: CourseMap): TodayStage | null {
  const all = map.circles.flatMap((circle) => circle.stages.filter((s) => s.nodes.length > 0).map((stage) => ({ circle, stage })));
  const withNow = all.find(({ stage }) => stage.nodes.some((n) => n.state === 'now'));
  return withNow ?? all.find(({ stage }) => !isFinished(stage)) ?? all[all.length - 1] ?? null;
}

/** Длина серии на экране «Задачи» — столько задач и предлагаем на день (Q11: 3 или 6 — вопрос владельцу). */
export const DAILY_SIZE = 10;

export interface DailyProgress {
  /** Задач игры решено сегодня (новые и реванш; экзамен не в счёт). */
  readonly solved: number;
  readonly size: number;
}

export function dailyProgress(attempts: readonly Attempt[], game: GameId, today: DayKey, size = DAILY_SIZE): DailyProgress {
  const solved = attempts.filter((a) => a.game === game && a.day === today && a.context !== 'exam').length;
  return { solved, size };
}

export interface RevancheSummary {
  /** Ошибки, которые пора отыграть сегодня — не больше, чем серия даст за день (10 на игру). */
  readonly due: number;
  /** Все ещё не отыгранные ошибки игры. */
  readonly active: number;
}

export function revancheSummary(cards: readonly ReviewCard[], attempts: readonly Attempt[], game: GameId, now: Date): RevancheSummary {
  const own = cards.filter((c) => c.game === game && c.status === 'active');
  const today = dayKey(now);
  const doneToday = attempts.filter((a) => a.game === game && a.context === 'revanche' && a.day === today).length;
  const left = Math.max(0, MAX_REVANCHES_PER_DAY - doneToday);
  return { due: Math.min(own.filter((c) => isDue(c, now)).length, left), active: own.length };
}
