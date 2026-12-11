import { readonly, reactive } from 'vue';

/** Счётчики в шапке. Пока прогресса нет — нули; наполнятся с вехи задач (M3). */
const state = reactive({ streakDays: 0, points: 0 });

export const stats = readonly(state);
