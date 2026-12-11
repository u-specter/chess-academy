/** Проверка файла прогресса перед импортом: формат, версия и тип каждого поля. */
import type { GameId } from '../puzzles/types';
import type { Attempt, ProgressFile, Rating, ReviewCard, StoredFsrsCard } from './types';

const GAMES: readonly GameId[] = ['chess', 'russian', 'international'];
const CONTEXTS = ['daily', 'revanche'] as const;
const OUTCOMES = ['clean', 'hinted', 'failed'] as const;
const STATUSES = ['active', 'cleared'] as const;
const HINT_LEVELS = [0, 1, 2, 3] as const;
const FSRS_STATES = [0, 1, 2, 3] as const;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

type Obj = Record<string, unknown>;

function fail(path: string, expected: string): never {
  throw new Error(`Файл прогресса не подходит: поле «${path}» — ожидалось ${expected}.`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'объект');
  return v as Obj;
}
function arr(v: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(v)) fail(path, 'список');
  return v;
}
function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'число');
  return v;
}
function nonNeg(v: unknown, path: string): number {
  const n = num(v, path);
  return n >= 0 ? n : fail(path, 'неотрицательное число');
}
function positive(v: unknown, path: string): number {
  const n = num(v, path);
  return n > 0 ? n : fail(path, 'положительное число');
}
function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v.length === 0) fail(path, 'непустая строка');
  return v;
}
function bool(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') fail(path, 'да/нет (boolean)');
  return v;
}
function day(v: unknown, path: string): string {
  return typeof v === 'string' && DAY_RE.test(v) ? v : fail(path, 'дата ГГГГ-ММ-ДД');
}
function oneOf<T>(v: unknown, options: readonly T[], path: string): T {
  if (!options.includes(v as T)) fail(path, `одно из: ${options.join(', ')}`);
  return v as T;
}

function parseAttempt(v: unknown, path: string): Attempt {
  const o = obj(v, path);
  const id = o.id;
  if (id !== undefined && !(Number.isSafeInteger(id) && (id as number) > 0)) fail(`${path}.id`, 'целое число больше 0');
  return {
    ...(id === undefined ? {} : { id: id as number }),
    game: oneOf(o.game, GAMES, `${path}.game`),
    puzzleId: str(o.puzzleId, `${path}.puzzleId`),
    context: oneOf(o.context, CONTEXTS, `${path}.context`),
    day: day(o.day, `${path}.day`),
    at: num(o.at, `${path}.at`),
    durationMs: nonNeg(o.durationMs, `${path}.durationMs`),
    outcome: oneOf(o.outcome, OUTCOMES, `${path}.outcome`),
    hintLevel: oneOf(o.hintLevel, HINT_LEVELS, `${path}.hintLevel`),
    rated: bool(o.rated, `${path}.rated`),
  };
}

function parseFsrs(v: unknown, path: string): StoredFsrsCard {
  const o = obj(v, path);
  const last = o.last_review;
  return {
    due: num(o.due, `${path}.due`),
    stability: nonNeg(o.stability, `${path}.stability`),
    difficulty: nonNeg(o.difficulty, `${path}.difficulty`),
    elapsed_days: nonNeg(o.elapsed_days, `${path}.elapsed_days`),
    scheduled_days: nonNeg(o.scheduled_days, `${path}.scheduled_days`),
    learning_steps: nonNeg(o.learning_steps, `${path}.learning_steps`),
    reps: nonNeg(o.reps, `${path}.reps`),
    lapses: nonNeg(o.lapses, `${path}.lapses`),
    state: oneOf(o.state, FSRS_STATES, `${path}.state`),
    last_review: last === null ? null : num(last, `${path}.last_review`),
  };
}

function parseHistory(v: unknown, path: string): ReviewCard['history'] {
  return arr(v, path).map((h, i) => {
    const o = obj(h, `${path}[${i}]`);
    return {
      day: day(o.day, `${path}[${i}].day`),
      puzzleId: str(o.puzzleId, `${path}[${i}].puzzleId`),
      outcome: oneOf(o.outcome, OUTCOMES, `${path}[${i}].outcome`),
    };
  });
}

function parseCard(v: unknown, path: string): ReviewCard {
  const o = obj(v, path);
  const game = oneOf(o.game, GAMES, `${path}.game`);
  const originPuzzleId = str(o.originPuzzleId, `${path}.originPuzzleId`);
  const id = str(o.id, `${path}.id`);
  if (id !== `${game}:${originPuzzleId}`) fail(`${path}.id`, `«${game}:${originPuzzleId}»`);
  return {
    id,
    game,
    motif: str(o.motif, `${path}.motif`),
    originPuzzleId,
    ratingAnchor: num(o.ratingAnchor, `${path}.ratingAnchor`),
    fsrs: parseFsrs(o.fsrs, `${path}.fsrs`),
    successDays: arr(o.successDays, `${path}.successDays`).map((d, i) => day(d, `${path}.successDays[${i}]`)),
    status: oneOf(o.status, STATUSES, `${path}.status`),
    createdDay: day(o.createdDay, `${path}.createdDay`),
    history: parseHistory(o.history, `${path}.history`),
  };
}

export function parseRating(v: unknown, path: string): Rating {
  const o = obj(v, path);
  return { rating: num(o.rating, `${path}.rating`), rd: positive(o.rd, `${path}.rd`), vol: positive(o.vol, `${path}.vol`) };
}

function parseRatings(v: unknown): ProgressFile['ratings'] {
  const o = obj(v, 'ratings');
  return Object.fromEntries(
    Object.entries(o).map(([game, r]) => [oneOf(game, GAMES, `ratings.${game}`), parseRating(r, `ratings.${game}`)]),
  );
}

function assertUnique<T>(items: readonly T[], key: (x: T) => unknown, path: string): void {
  const keys = items.map(key).filter((k) => k !== undefined);
  if (new Set(keys).size !== keys.length) fail(path, 'без повторяющихся id');
}

/** Разбирает неизвестные данные; при любой ошибке бросает Error с русским текстом. */
export function parseProgressFile(data: unknown): ProgressFile {
  const o = obj(data, 'файл');
  if (o.format !== 'chess-academy-progress') throw new Error('Это не файл прогресса «Академии».');
  if (o.version !== 1) throw new Error(`Версия файла прогресса ${String(o.version)} не поддерживается (нужна 1).`);
  const attempts = arr(o.attempts, 'attempts').map((a, i) => parseAttempt(a, `attempts[${i}]`));
  const cards = arr(o.cards, 'cards').map((c, i) => parseCard(c, `cards[${i}]`));
  assertUnique(attempts, (a) => a.id, 'attempts');
  assertUnique(cards, (c) => c.id, 'cards');
  return {
    format: 'chess-academy-progress',
    version: 1,
    exportedAt: num(o.exportedAt, 'exportedAt'),
    attempts,
    cards,
    ratings: parseRatings(o.ratings),
    points: nonNeg(o.points, 'points'),
  };
}
