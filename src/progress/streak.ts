/** Серия: дни подряд хотя бы с одной попыткой, заканчивая сегодня или вчера. */
import { addDays } from './clock';
import type { DayKey } from './types';

export function streakDays(days: readonly DayKey[], today: DayKey): number {
  const active = new Set(days);
  const yesterday = addDays(today, -1);
  let cursor = active.has(today) ? today : active.has(yesterday) ? yesterday : null;
  let count = 0;
  while (cursor !== null && active.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}
