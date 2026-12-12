/** Хранилище прогресса в IndexedDB (база `academy`, версия 1). Всё только на устройстве. */
import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { GameId } from '../puzzles/types';
import { DEFAULT_RATING } from './glicko2';
import type { Attempt, ProgressFile, Rating, ReviewCard } from './types';
import { parseProgressFile, parseRating } from './validate';

const DB_VERSION = 1;
const POINTS_KEY = 'points';
/** Пройденный урок хранится в meta: ключ `lesson:<id>`, значение — когда пройден (ms). Новая версия базы не нужна. */
const LESSON_PREFIX = 'lesson:';

interface AcademyDB extends DBSchema {
  attempts: { key: number; value: Attempt; indexes: { game: GameId } };
  cards: { key: string; value: ReviewCard; indexes: { game: GameId } };
  ratings: { key: GameId; value: Rating };
  meta: { key: string; value: number };
}

type Db = IDBPDatabase<AcademyDB>;
type StoreName = StoreNames<AcademyDB>;
type WriteTx = IDBPTransaction<AcademyDB, StoreName[], 'readwrite'>;

const ALL_STORES: StoreName[] = ['attempts', 'cards', 'ratings', 'meta'];

export interface ProgressChange {
  readonly attempt: Attempt;
  readonly card?: ReviewCard;
  readonly rating?: { readonly game: GameId; readonly value: Rating };
  /** Прибавка к очкам. */
  readonly points?: number;
}

export interface ProgressStore {
  commit(change: ProgressChange): Promise<void>;
  addAttempt(a: Attempt): Promise<void>;
  attempts(game?: GameId): Promise<Attempt[]>;
  cards(game?: GameId): Promise<ReviewCard[]>;
  putCard(c: ReviewCard): Promise<void>;
  rating(game: GameId): Promise<Rating>;
  putRating(game: GameId, r: Rating): Promise<void>;
  points(): Promise<number>;
  addPoints(n: number): Promise<void>;
  /**
   * Отметить урок пройденным и начислить очки — одной транзакцией.
   * false — урок уже был пройден: ничего не меняется, очков нет.
   */
  completeLesson(id: string, points: number, at: number): Promise<boolean>;
  /** Пройденные уроки: id → когда пройден (ms). */
  lessons(): Promise<Record<string, number>>;
  exportFile(): Promise<ProgressFile>;
  importFile(data: unknown): Promise<void>;
  clear(): Promise<void>;
  close(): void;
}

function upgrade(db: IDBPDatabase<AcademyDB>): void {
  const attempts = db.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
  attempts.createIndex('game', 'game');
  const cards = db.createObjectStore('cards', { keyPath: 'id' });
  cards.createIndex('game', 'game');
  db.createObjectStore('ratings');
  db.createObjectStore('meta');
}

/** Одна транзакция на запись: при любой ошибке откатывается целиком. */
async function writeTx(db: Db, work: (tx: WriteTx) => Promise<void>): Promise<void> {
  const tx = db.transaction(ALL_STORES, 'readwrite');
  try {
    await work(tx);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Транзакция уже прервана самой базой.
    }
    await tx.done.catch(() => undefined);
    throw error;
  }
  await tx.done;
}

/** Без id — ключ выдаст autoIncrement (id: undefined база не принимает). */
function attemptValue(a: Attempt): Attempt {
  const { id, ...rest } = a;
  return id === undefined ? rest : a;
}

function checkPoints(n: number): void {
  if (!Number.isFinite(n)) throw new Error('Очки должны быть числом.');
}

async function addPointsIn(tx: WriteTx, n: number): Promise<void> {
  const meta = tx.objectStore('meta');
  const current = (await meta.get(POINTS_KEY)) ?? 0;
  await meta.put(current + n, POINTS_KEY);
}

async function completeLessonIn(tx: WriteTx, id: string, points: number, at: number): Promise<boolean> {
  const meta = tx.objectStore('meta');
  const key = LESSON_PREFIX + id;
  if ((await meta.get(key)) !== undefined) return false;
  await meta.put(at, key);
  if (points) await addPointsIn(tx, points);
  return true;
}

async function lessonsFrom(meta: {
  getAllKeys(): Promise<string[]>;
  getAll(): Promise<number[]>;
}): Promise<Record<string, number>> {
  const [keys, values] = await Promise.all([meta.getAllKeys(), meta.getAll()]);
  return Object.fromEntries(
    keys.flatMap((k, i) => (k.startsWith(LESSON_PREFIX) && values[i] !== undefined ? [[k.slice(LESSON_PREFIX.length), values[i]]] : [])),
  );
}

async function applyChange(tx: WriteTx, change: ProgressChange): Promise<void> {
  await tx.objectStore('attempts').add(attemptValue(change.attempt));
  if (change.card) await tx.objectStore('cards').put(change.card);
  if (change.rating) await tx.objectStore('ratings').put(change.rating.value, change.rating.game);
  if (change.points) await addPointsIn(tx, change.points);
}

async function clearAll(tx: WriteTx): Promise<void> {
  for (const name of ALL_STORES) await tx.objectStore(name).clear();
}

async function replaceAll(tx: WriteTx, file: ProgressFile): Promise<void> {
  await clearAll(tx);
  // add, а не put: совпадение ключей прерывает транзакцию, а не перезаписывает попытку.
  for (const a of file.attempts) await tx.objectStore('attempts').add(attemptValue(a));
  for (const c of file.cards) await tx.objectStore('cards').put(c);
  for (const [game, r] of Object.entries(file.ratings) as [GameId, Rating][]) {
    await tx.objectStore('ratings').put(r, game);
  }
  await tx.objectStore('meta').put(file.points, POINTS_KEY);
  for (const [id, at] of Object.entries(file.lessons ?? {})) await tx.objectStore('meta').put(at, LESSON_PREFIX + id);
}

async function exportFrom(db: Db): Promise<ProgressFile> {
  const tx = db.transaction(ALL_STORES, 'readonly');
  const [attempts, cards, ratingKeys, ratingValues, points, lessons] = await Promise.all([
    tx.objectStore('attempts').getAll(),
    tx.objectStore('cards').getAll(),
    tx.objectStore('ratings').getAllKeys(),
    tx.objectStore('ratings').getAll(),
    tx.objectStore('meta').get(POINTS_KEY),
    lessonsFrom(tx.objectStore('meta')),
  ]);
  await tx.done;
  const ratings = Object.fromEntries(ratingKeys.map((k, i) => [k, ratingValues[i]]));
  return { format: 'chess-academy-progress', version: 1, exportedAt: Date.now(), attempts, cards, ratings, points: points ?? 0, lessons };
}

function createStore(db: Db): ProgressStore {
  return {
    async commit(change) {
      if (change.points !== undefined) checkPoints(change.points);
      if (change.rating) parseRating(change.rating.value, 'rating');
      await writeTx(db, (tx) => applyChange(tx, change));
    },
    async addAttempt(a) {
      await db.add('attempts', attemptValue(a));
    },
    attempts: (game) => (game ? db.getAllFromIndex('attempts', 'game', game) : db.getAll('attempts')),
    cards: (game) => (game ? db.getAllFromIndex('cards', 'game', game) : db.getAll('cards')),
    async putCard(c) {
      await db.put('cards', c);
    },
    rating: async (game) => (await db.get('ratings', game)) ?? DEFAULT_RATING,
    async putRating(game, r) {
      await db.put('ratings', parseRating(r, 'rating'), game);
    },
    points: async () => (await db.get('meta', POINTS_KEY)) ?? 0,
    async addPoints(n) {
      checkPoints(n);
      await writeTx(db, (tx) => addPointsIn(tx, n));
    },
    async completeLesson(id, points, at) {
      checkPoints(points);
      if (!id) throw new Error('Нет id урока.');
      let done = false;
      await writeTx(db, async (tx) => {
        done = await completeLessonIn(tx, id, points, at);
      });
      return done;
    },
    lessons: () => lessonsFrom(db.transaction('meta').objectStore('meta')),
    exportFile: () => exportFrom(db),
    async importFile(data) {
      const file = parseProgressFile(data);
      await writeTx(db, (tx) => replaceAll(tx, file));
    },
    clear: () => writeTx(db, clearAll),
    close: () => db.close(),
  };
}

export async function openProgressStore(dbName = 'academy'): Promise<ProgressStore> {
  const db = await openDB<AcademyDB>(dbName, DB_VERSION, { upgrade });
  return createStore(db);
}
