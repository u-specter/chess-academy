/**
 * V5 — лицензия и происхождение урока (CONTRACT «Правила проверки», PLAN §3.6, §3.8, §4.3).
 * - у каждого упомянутого sourceId (урок, журнал, цитаты) есть карточка;
 * - красных источников нет;
 * - у жёлтых нет позиций: `positions[].from` журнала не должен ссылаться на id жёлтого источника;
 *   и раз позиции из жёлтых брать нельзя, у урока должен быть хотя бы один зелёный источник;
 * - журнал есть, он этого урока и покрывает каждый шаг;
 * - цитаты не длиннее двух фраз и с локатором.
 */
import type { CheckResult, Lesson, Provenance, Source } from '../types';

const MAX_QUOTE_SENTENCES = 2;

/**
 * Число фраз: граница — знак конца фразы, пробел и заглавная буква (или конец текста).
 * Сокращения вроде «гл. 3, с. 41» фразу не обрывают.
 */
export function countSentences(text: string): number {
  const t = text.trim();
  if (t === '') return 0;
  return t.split(/(?<=[.!?…])\s+(?=[«"„(]?[A-ZА-ЯЁ])/u).filter((s) => s.trim() !== '').length;
}

function referencedIds(lesson: Lesson, prov: Provenance | undefined): readonly string[] {
  const ids = [
    ...lesson.sources.map((s) => s.sourceId),
    ...(prov?.sources ?? []),
    ...(prov?.quotes.map((q) => q.sourceId) ?? []),
  ];
  return [...new Set(ids)];
}

function cardIssues(ids: readonly string[], byId: ReadonlyMap<string, Source>): readonly string[] {
  return ids.flatMap((id) => {
    const card = byId.get(id);
    if (!card) return [`источник ${id}: нет карточки в sources.json`];
    return card.license.light === 'red' ? [`источник ${id}: красный, его нельзя использовать (${card.license.basis})`] : [];
  });
}

function yellowIssues(lesson: Lesson, prov: Provenance | undefined, byId: ReadonlyMap<string, Source>): readonly string[] {
  const yellow = [...byId.values()].filter((s) => s.license.light === 'yellow').map((s) => s.id);
  const fromYellow = (prov?.positions ?? []).flatMap((p) =>
    yellow.filter((id) => p.from.includes(id)).map((id) => `шаг ${p.step}: позиция из жёлтого источника ${id} — из жёлтых только идеи`),
  );
  const green = lesson.sources.some((s) => byId.get(s.sourceId)?.license.light === 'green');
  const noGreen = green ? [] : ['у урока нет зелёного источника: позиции нельзя брать из жёлтых'];
  return [...fromYellow, ...noGreen];
}

function provenanceIssues(lesson: Lesson, prov: Provenance | undefined): readonly string[] {
  if (!prov) return [`нет журнала происхождения ${lesson.provenanceId}`];
  if (prov.lessonId !== lesson.id) return [`журнал ${prov.id} относится к уроку ${prov.lessonId}, а не к ${lesson.id}`];
  const covered = new Set(prov.positions.filter((p) => p.from.trim() !== '').map((p) => p.step));
  return lesson.steps.filter((s) => !covered.has(s.n)).map((s) => `журнал не говорит, откуда позиция: шаг ${s.n}`);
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
    ...cardIssues(referencedIds(lesson, prov), byId),
    ...yellowIssues(lesson, prov, byId),
    ...provenanceIssues(lesson, prov),
    ...quoteIssues(prov),
  ];
  return issues.length === 0
    ? { id: 'V5-license', result: 'pass' }
    : { id: 'V5-license', result: 'fail', note: issues.join('; ') };
}
