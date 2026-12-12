/**
 * V5 — лицензия и происхождение урока (CONTRACT «Правила проверки», PLAN §3.6, §3.8, §4.3).
 * - у каждого упомянутого sourceId (урок, журнал, цитаты) есть карточка; красных нет;
 * - журнал есть, он этого урока и покрывает каждый шаг;
 * - происхождение каждой позиции (`positions[].from`) начинается с известного префикса,
 *   который ведёт к карточке, и эта карточка зелёная (из жёлтых — только идеи);
 * - цитаты не длиннее двух фраз и с локатором;
 * - approved урок проверен владельцем: в журнале reviewedBy и reviewedAt не null.
 * Не автоматизировано (нет заметок по жёлтым книгам): длинные совпадения текста и «подборки один в один».
 */
import type { CheckResult, Lesson, Provenance, Source } from '../types';

const MAX_QUOTE_SENTENCES = 2;

/** Префикс `positions[].from` → карточка источника. Плюс форма 'src.<id>: …' — прямо карточка. */
const FROM_PREFIXES: readonly (readonly [prefix: string, sourceId: string])[] = [
  ['lichess:', 'src.lichess-puzzles'],
  ['design/screens/', 'src.design-mockup'],
  ['gen:', 'src.draughts-core'],
];
const DIRECT_SOURCE_RE = /^(src\.[^\s:]+):/;

/** Карточка, на которую ссылается происхождение позиции; null — строка не распознана. */
export function positionSourceId(from: string): string | null {
  const t = from.trim();
  const prefixed = FROM_PREFIXES.find(([prefix]) => t.startsWith(prefix));
  if (prefixed) return prefixed[1];
  return DIRECT_SOURCE_RE.exec(t)?.[1] ?? null;
}

/** Сокращения, после которых точка не конец фразы. «т. е.» — две точки. */
const ABBREVIATIONS_RE = /(^|[\s(«"„])(т\.\s?е|гл|см|ст|с|п)\./giu;
const DOT_MARK = '\u0000';

/**
 * Число фраз: граница — знак конца фразы и пробел, дальше что угодно (заглавная, строчная, цифра, тире).
 * Точки сокращений из списка (гл., с., см., т. е., п., ст.) фразу не обрывают.
 */
export function countSentences(text: string): number {
  const masked = text.trim().replace(ABBREVIATIONS_RE, (m) => m.replaceAll('.', DOT_MARK));
  if (masked === '') return 0;
  return masked.split(/(?<=[.!?…])\s+(?=\S)/u).filter((s) => s.trim() !== '').length;
}

/** Все карточки, от которых зависит V5 урока (для хеша входов). */
export function referencedSourceIds(lesson: Lesson, prov: Provenance | undefined): readonly string[] {
  const ids = [
    ...lesson.sources.map((s) => s.sourceId),
    ...(prov?.sources ?? []),
    ...(prov?.quotes.map((q) => q.sourceId) ?? []),
    ...(prov?.positions.map((p) => positionSourceId(p.from)).filter((id): id is string => id !== null) ?? []),
  ];
  return [...new Set(ids)].sort();
}

function cardIssues(lesson: Lesson, prov: Provenance | undefined, byId: ReadonlyMap<string, Source>): readonly string[] {
  const ids = [...new Set([...lesson.sources.map((s) => s.sourceId), ...(prov?.sources ?? []), ...(prov?.quotes.map((q) => q.sourceId) ?? [])])];
  return ids.flatMap((id) => {
    const card = byId.get(id);
    if (!card) return [`источник ${id}: нет карточки в sources.json`];
    return card.license.light === 'red' ? [`источник ${id}: красный, его нельзя использовать (${card.license.basis})`] : [];
  });
}

function positionIssue(step: number, from: string, byId: ReadonlyMap<string, Source>): readonly string[] {
  const id = positionSourceId(from);
  if (id === null) return [`шаг ${step}: происхождение позиции «${from}» не распознано (нужно lichess:, design/screens/, gen: или src.<id>:)`];
  const card = byId.get(id);
  if (!card) return [`шаг ${step}: позиция из ${id}, а карточки ${id} нет в sources.json`];
  if (card.license.light === 'yellow') return [`шаг ${step}: позиция из жёлтого источника ${id} — из жёлтых только идеи`];
  if (card.license.light === 'red') return [`шаг ${step}: позиция из красного источника ${id}`];
  return [];
}

function provenanceIssues(lesson: Lesson, prov: Provenance | undefined, byId: ReadonlyMap<string, Source>): readonly string[] {
  if (!prov) return [`нет журнала происхождения ${lesson.provenanceId}`];
  if (prov.lessonId !== lesson.id) return [`журнал ${prov.id} относится к уроку ${prov.lessonId}, а не к ${lesson.id}`];
  const covered = new Set(prov.positions.filter((p) => p.from.trim() !== '').map((p) => p.step));
  const missing = lesson.steps.filter((s) => !covered.has(s.n)).map((s) => `журнал не говорит, откуда позиция: шаг ${s.n}`);
  return [...missing, ...prov.positions.flatMap((p) => positionIssue(p.step, p.from, byId))];
}

function reviewIssues(lesson: Lesson, prov: Provenance | undefined): readonly string[] {
  if (lesson.status !== 'approved' || !prov) return [];
  return prov.reviewedBy !== null && prov.reviewedAt !== null
    ? []
    : ['урок approved, но не проверен владельцем: в журнале нужны reviewedBy и reviewedAt'];
}

function quoteIssues(prov: Provenance | undefined): readonly string[] {
  return (prov?.quotes ?? []).flatMap((q, i) => {
    const long = countSentences(q.text) > MAX_QUOTE_SENTENCES ? [`цитата ${i + 1}: больше ${MAX_QUOTE_SENTENCES} фраз`] : [];
    const loc = q.locator.trim() === '' ? [`цитата ${i + 1}: нет локатора (глава, страница, строка)`] : [];
    return [...long, ...loc];
  });
}

/** V5 для урока целиком. */
export function checkLicense(lesson: Lesson, sources: readonly Source[], prov: Provenance | undefined): CheckResult {
  const byId = new Map(sources.map((s) => [s.id, s] as const));
  const issues = [
    ...cardIssues(lesson, prov, byId),
    ...provenanceIssues(lesson, prov, byId),
    ...reviewIssues(lesson, prov),
    ...quoteIssues(prov),
  ];
  return issues.length === 0
    ? { id: 'V5-license', result: 'pass' }
    : { id: 'V5-license', result: 'fail', note: issues.join('; ') };
}
