/** То, что зовёт экран «Задачи»: собрать очередь и записать итог задачи. */
import type { GameId, Puzzle } from '../puzzles/types';
import { dayKey } from './clock';
import { updateRating } from './glicko2';
import { POINTS } from './points';
import { cardIdFor, dueCards, openCard, pickRevanchePuzzle, recordRevanche } from './revanche';
import { pickNew } from './selection';
import type { ProgressChange, ProgressStore } from './store';
import type { Attempt, AttemptContext, HintLevel, Outcome, Rating, ReviewCard } from './types';

export interface QueueItem {
  puzzle: Puzzle;
  context: AttemptContext;
  cardId?: string;
}

export interface ResultInput {
  readonly item: QueueItem;
  readonly outcome: Outcome;
  readonly hintLevel: HintLevel;
  readonly durationMs: number;
}

export interface ResultSummary {
  readonly points: number;
  readonly cleared: boolean;
  readonly rated: boolean;
}

/** Не больше 10 реваншей в день на игру (research/06 §4.1, п. 5). */
export const MAX_REVANCHES_PER_DAY = 10;
/** RD задачи для Glicko-2: у Lichess рейтинг задач точнее, у шашечных — оценка вручную. */
const PUZZLE_RD: Readonly<Record<GameId, number>> = { chess: 80, russian: 100, international: 100 };

function revancheItems(cards: readonly ReviewCard[], pool: readonly Puzzle[], seen: ReadonlySet<string>): QueueItem[] {
  return cards.reduce<{ items: QueueItem[]; seen: ReadonlySet<string> }>(
    (acc, card) => {
      const puzzle = pickRevanchePuzzle(card, pool, acc.seen);
      if (!puzzle) return acc;
      return {
        items: [...acc.items, { puzzle, context: 'revanche', cardId: card.id }],
        seen: new Set([...acc.seen, puzzle.id]),
      };
    },
    { items: [], seen },
  ).items;
}

/** Сначала просроченные реванши этой игры (не больше 10 за день), затем новые задачи около «рейтинг − 300»; size — длина всей очереди. */
export async function buildQueue(
  store: ProgressStore,
  pool: readonly Puzzle[],
  game: GameId,
  now: Date,
  size = 10,
): Promise<QueueItem[]> {
  const [attempts, cards, rating] = await Promise.all([store.attempts(game), store.cards(game), store.rating(game)]);
  const gamePool = pool.filter((p) => p.game === game);
  const seen = new Set(attempts.map((a) => a.puzzleId));
  const today = dayKey(now);
  const doneToday = attempts.filter((a) => a.context === 'revanche' && a.day === today).length;
  const revancheCap = Math.min(Math.max(0, MAX_REVANCHES_PER_DAY - doneToday), size);
  // Сначала подбираем задачи всем просроченным: карточка, чьей задачи нет в пуле, не занимает место.
  const due = dueCards(cards, now, cards.length);
  const revanches = revancheItems(due, gamePool, seen).slice(0, revancheCap);
  const taken = new Set([...seen, ...revanches.map((i) => i.puzzle.id)]);
  const fresh = pickNew(gamePool, rating.rating, taken, Math.max(0, size - revanches.length));
  return [...revanches, ...fresh.map((puzzle): QueueItem => ({ puzzle, context: 'daily' }))];
}

const isSuccess = (o: Outcome): boolean => o !== 'failed';

function ratedUpdate(current: Rating, puzzle: Puzzle, outcome: Outcome): Rating {
  return updateRating(current, [{ rating: puzzle.rating, rd: PUZZLE_RD[puzzle.game], score: isSuccess(outcome) ? 1 : 0 }]);
}

interface Plan {
  readonly change: Omit<ProgressChange, 'attempt'>;
  readonly summary: ResultSummary;
}

/**
 * Задача дня или экзамена: первая попытка меняет рейтинг, провал открывает реванш.
 * Очки за «с первого раза» — только в задачах дня; на экзамене очки дают за сданный экзамен целиком.
 */
async function planDaily(store: ProgressStore, puzzle: Puzzle, outcome: Outcome, now: Date, exam: boolean): Promise<Plan> {
  const [attempts, cards, rating] = await Promise.all([store.attempts(puzzle.game), store.cards(puzzle.game), store.rating(puzzle.game)]);
  const rated = !attempts.some((a) => a.puzzleId === puzzle.id);
  const hasCard = cards.some((c) => c.id === cardIdFor(puzzle));
  const card = outcome === 'failed' && !hasCard ? openCard(puzzle, now) : undefined;
  const points = outcome === 'clean' && !exam ? POINTS.clean : 0;
  return {
    change: {
      ...(card ? { card } : {}),
      ...(rated ? { rating: { game: puzzle.game, value: ratedUpdate(rating, puzzle, outcome) } } : {}),
      points,
    },
    summary: { points, cleared: false, rated },
  };
}

async function planRevanche(store: ProgressStore, item: QueueItem, outcome: Outcome, now: Date): Promise<Plan> {
  const cards = await store.cards(item.puzzle.game);
  const card = cards.find((c) => c.id === item.cardId);
  if (!card) throw new Error('Карточка реванша не найдена: задача пришла из реванша, но карточки нет.');
  const next = recordRevanche(card, item.puzzle.id, outcome, now);
  const cleared = card.status !== 'cleared' && next.status === 'cleared';
  const points = (isSuccess(outcome) ? POINTS.revancheOnTime : 0) + (cleared ? POINTS.revancheCleared : 0);
  return { change: { card: next, points }, summary: { points, cleared, rated: false } };
}

/** Записывает попытку и всё, что из неё следует, одной транзакцией. */
export async function recordResult(store: ProgressStore, input: ResultInput, now: Date): Promise<ResultSummary> {
  const { item, outcome } = input;
  const plan =
    item.context === 'revanche'
      ? await planRevanche(store, item, outcome, now)
      : await planDaily(store, item.puzzle, outcome, now, item.context === 'exam');
  const attempt: Attempt = {
    game: item.puzzle.game,
    puzzleId: item.puzzle.id,
    context: item.context,
    day: dayKey(now),
    at: now.getTime(),
    durationMs: input.durationMs,
    outcome,
    hintLevel: input.hintLevel,
    rated: plan.summary.rated,
  };
  await store.commit({ ...plan.change, attempt });
  return plan.summary;
}
