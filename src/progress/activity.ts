/**
 * Учебные дни (research/06 §4.7): день засчитывается за любое учебное действие — задачу, экзамен или урок.
 * Из них считаются серия в шапке и цель недели на «Сегодня».
 */
import { addDays, dayKey, dayStart } from './clock';
import type { Attempt, DayKey } from './types';

/** Цель недели по умолчанию — «5 дней из 7», как на макете Main.dc.html. Настройка появится в онбординге. */
export const WEEK_GOAL = 5;
const WEEK_LENGTH = 7;

/**
 * Дни с попыткой задачи (в том числе экзамена) или пройденным уроком, без повторов и по порядку.
 * Урок хранит только дату первого прохождения — повтор пройденного урока день не засчитывает.
 */
export function activeDays(attempts: readonly Pick<Attempt, 'day'>[], lessons: Readonly<Record<string, number>>): DayKey[] {
  const days = new Set<DayKey>([...attempts.map((a) => a.day), ...Object.values(lessons).map((at) => dayKey(new Date(at)))]);
  return [...days].sort();
}

/** Понедельник недели, в которую входит день. */
export function weekStart(day: DayKey): DayKey {
  const fromMonday = (dayStart(day).getDay() + 6) % WEEK_LENGTH;
  return addDays(day, -fromMonday);
}

export interface WeekProgress {
  /** Учебных дней на этой неделе (с понедельника по сегодня). */
  readonly done: number;
  readonly goal: number;
  readonly reached: boolean;
}

export function weekProgress(active: readonly DayKey[], today: DayKey, goal = WEEK_GOAL): WeekProgress {
  const from = weekStart(today);
  const done = new Set(active.filter((d) => d >= from && d <= today)).size;
  return { done, goal, reached: done >= goal };
}
