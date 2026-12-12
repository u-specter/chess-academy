/**
 * Цифры экрана «Прогресс» (веха M7): задачи с первого раза, неделя по дням, лучшая серия, слабые места.
 * Всё выводится из уже сохранённых попыток — экран ничего не записывает.
 */
import type { GameId, Puzzle } from '../puzzles/types';
import { addDays } from './clock';
import { weekStart } from './activity';
import type { Attempt, DayKey } from './types';

/**
 * Первая попытка каждой задачи вне реванша — у неё `rated = true` (её же учитывает рейтинг).
 * Одна единица и для плитки «с первого раза», и для слабых мест: «N ошибок в M задачах» никогда не даст N > M.
 */
export function firstAttempts(attempts: readonly Attempt[]): Attempt[] {
  return attempts.filter((a) => a.rated);
}

export interface FirstTry {
  /** Задачи, решённые с первого раза (без подсказок и неверных ходов). */
  readonly clean: number;
  readonly total: number;
}

export function firstTry(attempts: readonly Attempt[]): FirstTry {
  const first = firstAttempts(attempts);
  return { clean: first.filter((a) => a.outcome === 'clean').length, total: first.length };
}

export type WeekDayState = 'done' | 'missed' | 'today' | 'upcoming';

export interface WeekDay {
  readonly day: DayKey;
  /** «Пн» … «Вс». */
  readonly short: string;
  /** «понедельник» … «воскресенье» — для подписи экранного диктора. */
  readonly long: string;
  readonly state: WeekDayState;
}

const SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const;
const LONG = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'] as const;

/** Неделя с понедельника: учебный день — «done», прошедший без занятий — «missed», сегодня без занятий — «today». */
export function weekDays(active: readonly DayKey[], today: DayKey): WeekDay[] {
  const done = new Set(active);
  const monday = weekStart(today);
  return SHORT.map((short, i) => {
    const day = addDays(monday, i);
    const state: WeekDayState = done.has(day) ? 'done' : day < today ? 'missed' : day === today ? 'today' : 'upcoming';
    return { day, short, long: LONG[i] ?? short, state };
  });
}

/** Самая длинная серия учебных дней подряд за всё время. */
export function longestStreak(active: readonly DayKey[]): number {
  const days = [...new Set(active)].sort();
  let best = 0;
  let run = 0;
  let prev: DayKey | null = null;
  for (const day of days) {
    run = prev !== null && addDays(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

/** Тема слабая, если ошибок в ней не меньше трёх (research/06 §4.8). */
export const WEAK_MIN_MISTAKES = 3;

export interface WeakSpot {
  readonly game: GameId;
  readonly motif: string;
  /** Задач темы, решавшихся впервые. */
  readonly tasks: number;
  /** Из них с ошибкой (неверный ход или открытое решение). */
  readonly mistakes: number;
  /** Результат темы по формуле Lichess. */
  readonly performance: number;
  /** Результат по всей игре — с ним сравнивается тема. */
  readonly overall: number;
  /** Ещё не решавшиеся задачи темы — их предложит «Потренировать». */
  readonly fresh: number;
}

interface Scored {
  readonly attempt: Attempt;
  readonly puzzle: Puzzle;
}

/** Формула дашборда Lichess: средний рейтинг задач − 500 + 1000 × доля решённых с первого раза. */
export function performance(items: readonly Scored[]): number {
  const n = items.length;
  if (n === 0) return 0;
  const avg = items.reduce((s, x) => s + x.puzzle.rating, 0) / n;
  const clean = items.filter((x) => x.attempt.outcome === 'clean').length;
  return Math.round(avg - 500 + (1000 * clean) / n);
}

/** Группировка за один проход: локальный Map не выходит наружу, копировать его на каждом шаге незачем. */
function groupBy<T>(items: readonly T[], key: (x: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const x of items) {
    const k = key(x);
    const list = groups.get(k);
    if (list) list.push(x);
    else groups.set(k, [x]);
  }
  return groups;
}

/**
 * Слабые места игры: ошибок не меньше трёх и результат темы ниже результата по всей игре.
 * Задачи, которых больше нет в пакете, не учитываются — у них неизвестны мотив и рейтинг.
 * Порядок: сначала худший результат, при равенстве — по ключу мотива.
 */
export function weakSpots(game: GameId, attempts: readonly Attempt[], pack: readonly Puzzle[]): WeakSpot[] {
  const byId = new Map(pack.map((p) => [p.id, p]));
  const scored = firstAttempts(attempts.filter((a) => a.game === game)).flatMap((attempt): Scored[] => {
    const puzzle = byId.get(attempt.puzzleId);
    return puzzle ? [{ attempt, puzzle }] : [];
  });
  const overall = performance(scored);
  const seen = new Set(attempts.filter((a) => a.game === game).map((a) => a.puzzleId));
  return [...groupBy(scored, (x) => x.puzzle.motif)]
    .map(([motif, items]): WeakSpot => ({
      game,
      motif,
      tasks: items.length,
      mistakes: items.filter((x) => x.attempt.outcome === 'failed').length,
      performance: performance(items),
      overall,
      fresh: pack.filter((p) => p.game === game && p.motif === motif && !seen.has(p.id)).length,
    }))
    .filter((w) => w.mistakes >= WEAK_MIN_MISTAKES && w.performance < w.overall)
    .sort((a, b) => a.performance - b.performance || (a.motif < b.motif ? -1 : a.motif > b.motif ? 1 : 0));
}
