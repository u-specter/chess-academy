/** Проверка файла прогресса перед импортом: формат, версия и тип каждого поля. */
import type { GameId } from '../puzzles/types';
import { RATING_LIMITS } from './glicko2';
import type { Attempt, ExamRecord, Profile, ProgressFile, Rating, ReviewCard, StartLevel, StoredFsrsCard } from './types';

const GAMES: readonly GameId[] = ['chess', 'russian', 'international'];
const CONTEXTS = ['daily', 'revanche', 'exam'] as const;
const OUTCOMES = ['clean', 'hinted', 'failed'] as const;
const STATUSES = ['active', 'cleared'] as const;
const HINT_LEVELS = [0, 1, 2, 3] as const;
const FSRS_STATES = [0, 1, 2, 3] as const;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Предел ms, который ещё помещается в Date. */
const MAX_TIME = 8.64e15;
const FSRS_NEW = 0;
const DIFFICULTY = { min: 1, max: 10 } as const;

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
function inRange(v: unknown, lo: number, hi: number, path: string): number {
  const n = num(v, path);
  return n >= lo && n <= hi ? n : fail(path, `число от ${lo} до ${hi}`);
}
function positiveUpTo(v: unknown, hi: number, path: string): number {
  const n = num(v, path);
  return n > 0 && n <= hi ? n : fail(path, `число больше 0 и не больше ${hi}`);
}
function time(v: unknown, path: string): number {
  return inRange(v, -MAX_TIME, MAX_TIME, path);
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

/** У новой карточки (state New) stability и difficulty равны 0; у остальных — рабочие значения FSRS. */
function checkMemory(card: StoredFsrsCard, path: string): StoredFsrsCard {
  if (card.state === FSRS_NEW) return card;
  if (card.stability <= 0) fail(`${path}.stability`, 'число больше 0');
  inRange(card.difficulty, DIFFICULTY.min, DIFFICULTY.max, `${path}.difficulty`);
  return card;
}

function parseFsrs(v: unknown, path: string): StoredFsrsCard {
  const o = obj(v, path);
  const card = parseFsrsFields(o, path);
  if (card.last_review !== null && card.last_review > card.due) fail(`${path}.last_review`, 'время не позже due');
  return checkMemory(card, path);
}

function parseFsrsFields(o: Obj, path: string): StoredFsrsCard {
  const last = o.last_review;
  return {
    due: time(o.due, `${path}.due`),
    stability: nonNeg(o.stability, `${path}.stability`),
    difficulty: inRange(o.difficulty, 0, DIFFICULTY.max, `${path}.difficulty`),
    elapsed_days: nonNeg(o.elapsed_days, `${path}.elapsed_days`),
    scheduled_days: nonNeg(o.scheduled_days, `${path}.scheduled_days`),
    learning_steps: nonNeg(o.learning_steps, `${path}.learning_steps`),
    reps: nonNeg(o.reps, `${path}.reps`),
    lapses: nonNeg(o.lapses, `${path}.lapses`),
    state: oneOf(o.state, FSRS_STATES, `${path}.state`),
    last_review: last === null ? null : time(last, `${path}.last_review`),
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
  return {
    rating: num(o.rating, `${path}.rating`),
    rd: positiveUpTo(o.rd, RATING_LIMITS.maxRd, `${path}.rd`),
    vol: inRange(o.vol, RATING_LIMITS.minVol, RATING_LIMITS.maxVol, `${path}.vol`),
  };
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

/** Смесь попыток с id и без id может перезаписать попытки при импорте. */
function assertIdsAllOrNone(attempts: readonly Attempt[]): void {
  const withId = attempts.filter((a) => a.id !== undefined).length;
  if (withId !== 0 && withId !== attempts.length) {
    throw new Error('Файл прогресса не подходит: у одних попыток есть id, у других нет — нужно одно из двух.');
  }
}

const LESSON_ID_RE = /^[a-z]+\.[A-Za-z0-9]+\.[A-Za-z0-9]+$/;

/** Пройденные уроки (с вехи M5). В старых файлах поля нет — это пустой список. */
function parseLessons(v: unknown): Record<string, number> {
  if (v === undefined) return {};
  const o = obj(v, 'lessons');
  return Object.fromEntries(
    Object.entries(o).map(([id, at]) => {
      if (!LESSON_ID_RE.test(id)) fail(`lessons.${id}`, 'id урока вида «chess.T06.L1»');
      return [id, time(at, `lessons.${id}`)];
    }),
  );
}

/** id экзамена: игра, круг, этап — «chess.c1.s0». */
export const EXAM_ID_RE = /^(chess|russian|international)\.c[1-9]\d*\.s\d$/;

export function parseExamRecord(v: unknown, path: string): ExamRecord {
  const o = obj(v, path);
  const size = num(o.size, `${path}.size`);
  if (!Number.isInteger(size) || size < 1) fail(`${path}.size`, 'целое число больше 0');
  const score = num(o.score, `${path}.score`);
  if (!Number.isInteger(score) || score < 0 || score > size) fail(`${path}.score`, `целое число от 0 до ${size}`);
  const passed = bool(o.passed, `${path}.passed`);
  // Порог может меняться, но «сдан» без единой решённой задачи — испорченная запись.
  if (passed && score === 0) fail(`${path}.passed`, 'false при нулевом результате');
  return { day: day(o.day, `${path}.day`), at: time(o.at, `${path}.at`), score, size, passed };
}

/** Экзамены (с вехи M6). В старых файлах поля нет — это пустой список. */
function parseExams(v: unknown): Record<string, ExamRecord> {
  if (v === undefined) return {};
  const o = obj(v, 'exams');
  return Object.fromEntries(
    Object.entries(o).map(([id, rec]) => {
      if (!EXAM_ID_RE.test(id)) fail(`exams.${id}`, 'id экзамена вида «chess.c1.s0»');
      return [id, parseExamRecord(rec, `exams.${id}`)];
    }),
  );
}

const LEVELS: readonly StartLevel[] = ['new', 'rules'];
export const WEEK_GOAL_MIN = 1;
export const WEEK_GOAL_MAX = 7;

export function parseProfile(v: unknown, path: string): Profile {
  const o = obj(v, path);
  const games = arr(o.games, `${path}.games`).map((g, i) => oneOf(g, GAMES, `${path}.games[${i}]`));
  if (games.length === 0) fail(`${path}.games`, 'хотя бы одну игру');
  if (new Set(games).size !== games.length) fail(`${path}.games`, 'игры без повторов');
  const rawLevels = obj(o.levels, `${path}.levels`);
  // Уровень игры, которую не выбрали, ни на что не влияет — не храним его.
  const levels = Object.fromEntries(
    Object.entries(rawLevels)
      .map(([g, lvl]) => [oneOf(g, GAMES, `${path}.levels.${g}`), oneOf(lvl, LEVELS, `${path}.levels.${g}`)] as const)
      .filter(([g]) => games.includes(g)),
  );
  const weekGoal = inRange(o.weekGoal, WEEK_GOAL_MIN, WEEK_GOAL_MAX, `${path}.weekGoal`);
  if (!Number.isInteger(weekGoal)) fail(`${path}.weekGoal`, `целое число от ${WEEK_GOAL_MIN} до ${WEEK_GOAL_MAX}`);
  return { games, levels, weekGoal, at: time(o.at, `${path}.at`) };
}

/** Разбирает неизвестные данные; при любой ошибке бросает Error с русским текстом. */
export function parseProgressFile(data: unknown): ProgressFile {
  const o = obj(data, 'файл');
  if (o.format !== 'chess-academy-progress') throw new Error('Это не файл прогресса «Академии».');
  if (o.version !== 1) throw new Error(`Версия файла прогресса ${String(o.version)} не поддерживается (нужна 1).`);
  const attempts = arr(o.attempts, 'attempts').map((a, i) => parseAttempt(a, `attempts[${i}]`));
  const cards = arr(o.cards, 'cards').map((c, i) => parseCard(c, `cards[${i}]`));
  assertIdsAllOrNone(attempts);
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
    lessons: parseLessons(o.lessons),
    exams: parseExams(o.exams),
    ...(o.profile === undefined ? {} : { profile: parseProfile(o.profile, 'profile') }),
  };
}
