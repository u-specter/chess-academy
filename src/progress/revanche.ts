/** Реванш (research/06 §4.1): карточка на задачу с ошибкой, возвраты по FSRS, отыгран — два успеха в разные дни. */
import type { Puzzle } from '../puzzles/types';
import { dayKey } from './clock';
import { newFsrsCard, reviewFsrs } from './fsrs';
import { compareIds } from './selection';
import type { Outcome, ReviewCard } from './types';

/** Ширина окна рейтинга для «сестёр». */
const SISTER_RATING_WINDOW = 200;
const DEFAULT_DUE_LIMIT = 10;
const DAYS_TO_CLEAR = 2;

export const cardIdFor = (puzzle: Pick<Puzzle, 'game' | 'id'>): string => `${puzzle.game}:${puzzle.id}`;

/** Ошибка вне реванша: новая карточка, FSRS получает Again. history пуст — в нём только записи реванша. */
export function openCard(puzzle: Puzzle, now: Date): ReviewCard {
  return {
    id: cardIdFor(puzzle),
    game: puzzle.game,
    motif: puzzle.motif,
    originPuzzleId: puzzle.id,
    ratingAnchor: puzzle.rating,
    fsrs: reviewFsrs(newFsrsCard(now), 'failed', now),
    successDays: [],
    status: 'active',
    createdDay: dayKey(now),
    history: [],
  };
}

function nextSuccessDays(card: ReviewCard, outcome: Outcome, today: string): readonly string[] {
  if (outcome === 'failed') return [];
  return card.successDays[card.successDays.length - 1] === today ? card.successDays : [...card.successDays, today];
}

export function recordRevanche(card: ReviewCard, puzzleId: string, outcome: Outcome, now: Date): ReviewCard {
  const today = dayKey(now);
  const successDays = nextSuccessDays(card, outcome, today);
  return {
    ...card,
    fsrs: reviewFsrs(card.fsrs, outcome, now),
    successDays,
    status: successDays.length >= DAYS_TO_CLEAR ? 'cleared' : 'active',
    history: [...card.history, { day: today, puzzleId, outcome }],
  };
}

/** Сравнение по локальным дням: ошибка вечером возвращается уже утром следующего дня. */
export function isDue(card: ReviewCard, now: Date): boolean {
  return card.status === 'active' && dayKey(new Date(card.fsrs.due)) <= dayKey(now);
}

export function dueCards(cards: readonly ReviewCard[], now: Date, limit = DEFAULT_DUE_LIMIT): ReviewCard[] {
  return cards
    .filter((c) => isDue(c, now))
    .sort((a, b) => a.fsrs.due - b.fsrs.due || compareIds(a.id, b.id))
    .slice(0, Math.max(0, limit));
}

function nearestSister(card: ReviewCard, pool: readonly Puzzle[], seen: ReadonlySet<string>): Puzzle | null {
  const sisters = pool.filter(
    (p) =>
      p.game === card.game &&
      p.motif === card.motif &&
      p.id !== card.originPuzzleId &&
      !seen.has(p.id) &&
      Math.abs(p.rating - card.ratingAnchor) <= SISTER_RATING_WINDOW,
  );
  const distance = (p: Puzzle): number => Math.abs(p.rating - card.ratingAnchor);
  const sorted = [...sisters].sort((a, b) => distance(a) - distance(b) || compareIds(a.id, b.id));
  return sorted[0] ?? null;
}

/** Первый возврат — исходная задача; дальше — ближайшая «сестра», иначе снова исходная. */
export function pickRevanchePuzzle(card: ReviewCard, pool: readonly Puzzle[], seen: ReadonlySet<string>): Puzzle | null {
  const origin = pool.find((p) => p.game === card.game && p.id === card.originPuzzleId) ?? null;
  if (card.history.length === 0) return origin;
  return nearestSister(card, pool, seen) ?? origin;
}
