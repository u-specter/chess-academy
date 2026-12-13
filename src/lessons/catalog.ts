/**
 * Каталог уроков для приложения (веха M5): урок, его тема, источники и вердикт проверки.
 *
 * Открыть можно только урок, который прошёл проверку целиком: все шаги и V5 урока — `passed`.
 * Пока владелец не утвердил урок, он остаётся черновиком (`status: 'draft'`) — экран это показывает.
 * Статус урока здесь не меняется никогда: утверждает только владелец.
 */
import type { ContentReport, Lesson, Source, Topic } from '../content/types';
import type { GameId } from '../puzzles/types';

const LESSONS = import.meta.glob<unknown>('../content/data/lessons/*.json', { import: 'default' });
const REPORT = import.meta.glob<unknown>('../content/data/report.json', { import: 'default' });
const SOURCES = import.meta.glob<unknown>('../content/data/sources.json', { import: 'default' });
const TOPICS = import.meta.glob<unknown>('../content/data/topics.json', { import: 'default' });

export interface SourceLine {
  readonly title: string;
  readonly url?: string;
  /** Задачи Lichess, взятые в урок: ссылки на lichess.org/training. */
  readonly puzzles: readonly string[];
}

export interface CatalogLesson {
  readonly lesson: Lesson;
  readonly topic: Topic | null;
  /** Все шаги и лицензия прошли проверку. */
  readonly verified: boolean;
  readonly sources: readonly SourceLine[];
}

export const GAME_TITLE: Readonly<Record<GameId, string>> = {
  chess: 'Шахматы',
  russian: 'Русские шашки',
  international: 'Международные шашки',
};

async function loadOne(map: Record<string, () => Promise<unknown>>): Promise<unknown> {
  const load = Object.values(map)[0];
  return load ? load() : null;
}

function isLesson(x: unknown): x is Lesson {
  return typeof x === 'object' && x !== null && typeof (x as Lesson).id === 'string' && Array.isArray((x as Lesson).steps);
}

function isReport(x: unknown): x is ContentReport {
  return typeof x === 'object' && x !== null && Array.isArray((x as ContentReport).items) && Array.isArray((x as ContentReport).lessons);
}

const asArray = <T>(x: unknown): readonly T[] => (Array.isArray(x) ? (x as T[]) : []);

/** Урок прошёл проверку: у каждого шага есть запись отчёта со статусом passed, и сам урок passed. */
export function isVerified(lesson: Lesson, report: ContentReport | null): boolean {
  if (!report) return false;
  const verdict = report.lessons.find((l) => l.id === lesson.id);
  if (verdict?.status !== 'passed') return false;
  return lesson.steps.every((s) => report.items.some((i) => i.lessonId === lesson.id && i.step === s.n && i.status === 'passed'));
}

/** Строки блока «Источник»: без повторов, без служебных пометок из locator. */
export function sourceLines(lesson: Lesson, sources: readonly Source[]): SourceLine[] {
  const ids = [...new Set(lesson.sources.map((s) => s.sourceId))];
  return ids.flatMap((id) => {
    const src = sources.find((s) => s.id === id);
    if (!src) return [];
    const puzzles = lesson.sources
      .filter((s) => s.sourceId === id && s.locator.startsWith('lichess:'))
      .map((s) => s.locator.slice('lichess:'.length));
    return [{ title: src.title, ...(src.url ? { url: src.url } : {}), puzzles }];
  });
}

let cache: Promise<readonly CatalogLesson[]> | null = null;

/** Все уроки с вердиктом проверки (загружаются один раз). */
export function loadCatalog(): Promise<readonly CatalogLesson[]> {
  cache ??= build().catch((e: unknown) => {
    cache = null;
    throw e;
  });
  return cache;
}

async function build(): Promise<readonly CatalogLesson[]> {
  const [rawLessons, rawReport, rawSources, rawTopics] = await Promise.all([
    Promise.all(Object.values(LESSONS).map((load) => load())),
    loadOne(REPORT),
    loadOne(SOURCES),
    loadOne(TOPICS),
  ]);
  const report = isReport(rawReport) ? rawReport : null;
  const sources = asArray<Source>(rawSources);
  const topics = asArray<Topic>(rawTopics);
  return rawLessons
    .filter(isLesson)
    .map((lesson) => ({
      lesson,
      topic: topics.find((t) => t.id === lesson.topic) ?? null,
      verified: isVerified(lesson, report),
      sources: sourceLines(lesson, sources),
    }))
    .sort((a, b) => a.lesson.id.localeCompare(b.lesson.id, 'en'));
}

let topicsCache: Promise<readonly Topic[]> | null = null;

/** Темы курса из topics.json (загружаются один раз). */
export function loadTopics(): Promise<readonly Topic[]> {
  topicsCache ??= loadOne(TOPICS)
    .then((raw) => asArray<Topic>(raw))
    .catch((e: unknown) => {
      topicsCache = null;
      throw e;
    });
  return topicsCache;
}

let sourcesCache: Promise<readonly Source[]> | null = null;

/** Карточки источников из sources.json (загружаются один раз). */
export function loadSources(): Promise<readonly Source[]> {
  sourcesCache ??= loadOne(SOURCES)
    .then((raw) => asArray<Source>(raw))
    .catch((e: unknown) => {
      sourcesCache = null;
      throw e;
    });
  return sourcesCache;
}

/** Урок, который можно открыть, или причина, почему нельзя. */
export async function findLesson(id: string): Promise<CatalogLesson | { readonly missing: string }> {
  const entry = (await loadCatalog()).find((c) => c.lesson.id === id);
  if (!entry) return { missing: 'Такого урока нет.' };
  if (!entry.verified) return { missing: 'Урок не прошёл проверку движком и пока закрыт. Подробности — в «Отчёте проверки контента».' };
  return entry;
}
