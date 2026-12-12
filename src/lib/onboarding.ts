/**
 * Первый запуск (онбординг M6): «Сегодня» открывается после знакомства — выбора игр, уровня и цели недели.
 * Знакомство пройдено, если выбор сохранён в прогрессе или его пропустили (отметка в localStorage).
 */
import { progressStore } from './progress';

const DONE_KEY = 'academy.onboarded';

function hasMark(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(DONE_KEY, '1');
  } catch {
    // Без localStorage выбор всё равно в прогрессе; пропуск без выбора просто покажет знакомство ещё раз.
  }
}

/** Нужно ли знакомство. Хранилище недоступно — не задерживаем: «Сегодня» само покажет ошибку. */
export async function needsOnboarding(): Promise<boolean> {
  if (hasMark()) return false;
  try {
    const profile = await (await progressStore()).profile();
    if (profile) markOnboarded();
    return profile === null;
  } catch {
    return false;
  }
}
