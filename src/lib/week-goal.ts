import { WEEK_GOAL_MAX, WEEK_GOAL_MIN } from '../progress/validate';
import { plural } from './plural';

/** Варианты цели недели: учебных дней из 7. */
export const WEEK_GOALS: readonly number[] = Array.from({ length: WEEK_GOAL_MAX - WEEK_GOAL_MIN + 1 }, (_, i) => WEEK_GOAL_MIN + i);

/** «3 дня в неделю». */
export function weekGoalText(n: number): string {
  return `${n} ${plural(n, ['день', 'дня', 'дней'])} в неделю`;
}
