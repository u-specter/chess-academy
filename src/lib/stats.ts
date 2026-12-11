import { readonly, reactive } from 'vue';

/** Счётчики в шапке: очки и серия дней. Наполняются из прогресса (src/lib/progress.ts). */
const state = reactive({ streakDays: 0, points: 0 });

export const stats = readonly(state);

export function setStats(next: { streakDays: number; points: number }): void {
  state.streakDays = next.streakDays;
  state.points = next.points;
}
