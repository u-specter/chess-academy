/** Хранилище прогресса в IndexedDB (база `academy`, версия 1). Всё только на устройстве. */
import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { GameId } from '../puzzles/types';
import { DEFAULT_RATING } from './glicko2';
import type { Attempt, ExamRecord, Profile, ProgressFile, Rating, ReviewCard } from './types';
import { EXAM_ID_RE, parseExamRecord, parseProfile, parseProgressFile, parseRating } from './validate';

const DB_VERSION = 1;
const POINTS_KEY = 'points';
/** Пройденный урок хранится в meta: ключ `lesson:<id>`, значение — когда пройден (ms). Новая версия базы не нужна. */
const LESSON_PREFIX = 'lesson:';
/** Экзамен этапа (M6): ключ `exam:<id>`, значение — ExamRecord последней попытки. */
const EXAM_PREFIX = 'exam:';
/** Выбор при первом запуске (онбординг M6). */
const PROFILE_KEY = 'profile';

type MetaValue = number | ExamRecord | Profile;
const asNumber = (v: MetaValue | undefined): number | undefined => (typeof v === 'number' ? v : undefined);
const asExam = (v: MetaValue | undefined): ExamRecord | undefined => (typeof v === 'object' && v !== null && 'passed' in v ? v : undefined);
const asProfile = (v: MetaValue | undefined): Profile | undefined => (typeof v === 'object' && v !== null && 'games' in v ? v : undefined);

interface AcademyDB extends DBSchema {
  attempts: { key: number; value: Attempt; indexes: { game: GameId } };
  cards: { key: string; value: ReviewCard; indexes: { game: GameId } };
  ratings: { key: GameId; value: Rating };
  meta: { key: string; value: MetaValue };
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
  /**
   * Записать попытку экзамена. Начало экзамена записывается сразу как несданное (уход = провал,
   * пересдача завтра), конец — итогом. Сданный экзамен не перезаписывается: тогда false и очков нет.
   * Очки начисляются в той же транзакции, только если запись сдана.
   */
  recordExam(id: string, record: ExamRecord, points: number): Promise<boolean>;
  /** Экзамены: id → последняя попытка. */
  exams(): Promise<Record<string, ExamRecord>>;
  /** Выбор при первом запуске; null — онбординг не пройден. */
  profile(): Promise<Profile | null>;
  /** Сохранить выбор онбординга (заменяет прежний). */
  saveProfile(p: Profile): Promise<void>;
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
  const current = asNumber(await meta.get(POINTS_KEY)) ?? 0;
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

async function recordExamIn(tx: WriteTx, id: string, record: ExamRecord, points: number): Promise<boolean> {
  const meta = tx.objectStore('meta');
  const key = EXAM_PREFIX + id;
  if (asExam(await meta.get(key))?.passed) return false;
  await meta.put(record, key);
  if (record.passed && points) await addPointsIn(tx, points);
  return true;
}

interface MetaReader {
  getAllKeys(): Promise<string[]>;
  getAll(): Promise<MetaValue[]>;
}

/** Записи meta с префиксом: ключ без префикса → значение нужного вида. */
async function metaWithPrefix<T>(meta: MetaReader, prefix: string, pick: (v: MetaValue | undefined) => T | undefined): Promise<Record<string, T>> {
  const [keys, values] = await Promise.all([meta.getAllKeys(), meta.getAll()]);
  return Object.fromEntries(
    keys.flatMap((k, i) => {
      const v = k.startsWith(prefix) ? pick(values[i]) : undefined;
      return v === undefined ? [] : [[k.slice(prefix.length), v]];
    }),
  );
}

const lessonsFrom = (meta: MetaReader): Promise<Record<string, number>> => metaWithPrefix(meta, LESSON_PREFIX, asNumber);
const examsFrom = (meta: MetaReader): Promise<Record<string, ExamRecord>> => metaWithPrefix(meta, EXAM_PREFIX, asExam);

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
  // Выбор знакомства — настройка, а не прогресс: файл без него (до M6) прежний выбор не стирает.
  const profile = file.profile ?? asProfile(await tx.objectStore('meta').get(PROFILE_KEY));
  await clearAll(tx);
  // add, а не put: совпадение ключей прерывает транзакцию, а не перезаписывает попытку.
  for (const a of file.attempts) await tx.objectStore('attempts').add(attemptValue(a));
  for (const c of file.cards) await tx.objectStore('cards').put(c);
  for (const [game, r] of Object.entries(file.ratings) as [GameId, Rating][]) {
    await tx.objectStore('ratings').put(r, game);
  }
  await tx.objectStore('meta').put(file.points, POINTS_KEY);
  for (const [id, at] of Object.entries(file.lessons ?? {})) await tx.objectStore('meta').put(at, LESSON_PREFIX + id);
  for (const [id, rec] of Object.entries(file.exams ?? {})) await tx.objectStore('meta').put(rec, EXAM_PREFIX + id);
  if (profile) await tx.objectStore('meta').put(profile, PROFILE_KEY);
}

const withProfile = (p: Profile | undefined): { profile?: Profile } => (p ? { profile: p } : {});

async function exportFrom(db: Db): Promise<ProgressFile> {
  const tx = db.transaction(ALL_STORES, 'readonly');
  const [attempts, cards, ratingKeys, ratingValues, points, lessons, exams, profile] = await Promise.all([
    tx.objectStore('attempts').getAll(),
    tx.objectStore('cards').getAll(),
    tx.objectStore('ratings').getAllKeys(),
    tx.objectStore('ratings').getAll(),
    tx.objectStore('meta').get(POINTS_KEY),
    lessonsFrom(tx.objectStore('meta')),
    examsFrom(tx.objectStore('meta')),
    tx.objectStore('meta').get(PROFILE_KEY),
  ]);
  await tx.done;
  const ratings = Object.fromEntries(ratingKeys.map((k, i) => [k, ratingValues[i]]));
  return { format: 'chess-academy-progress', version: 1, exportedAt: Date.now(), attempts, cards, ratings, points: asNumber(points) ?? 0, lessons, exams, ...withProfile(asProfile(profile)) };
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
    points: async () => asNumber(await db.get('meta', POINTS_KEY)) ?? 0,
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
    async recordExam(id, record, points) {
      checkPoints(points);
      if (!EXAM_ID_RE.test(id)) throw new Error(`Неверный id экзамена: «${id}».`);
      const checked = parseExamRecord(record, 'exam');
      let written = false;
      await writeTx(db, async (tx) => {
        written = await recordExamIn(tx, id, checked, points);
      });
      return written;
    },
    exams: () => examsFrom(db.transaction('meta').objectStore('meta')),
    profile: async () => asProfile(await db.get('meta', PROFILE_KEY)) ?? null,
    async saveProfile(p) {
      await db.put('meta', parseProfile(p, 'profile'), PROFILE_KEY);
    },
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
