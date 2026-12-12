import { openProgressStore, type ProgressStore } from '../progress/store';
import { now, dayKey } from '../progress/clock';
import { activeDays } from '../progress/activity';
import { streakDays } from '../progress/streak';
import { setStats } from './stats';

/** Одно хранилище прогресса на всё приложение (IndexedDB открывается при первом обращении). */
let opening: Promise<ProgressStore> | null = null;

export function progressStore(): Promise<ProgressStore> {
  opening ??= openProgressStore();
  return opening;
}

/** Обновить очки и серию в шапке по данным хранилища. */
export async function refreshStats(): Promise<void> {
  const store = await progressStore();
  const [points, attempts, lessons] = await Promise.all([store.points(), store.attempts(), store.lessons()]);
  setStats({ points, streakDays: streakDays(activeDays(attempts, lessons), dayKey(now())) });
}
