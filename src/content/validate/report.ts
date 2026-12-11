/**
 * Отчёт проверки (CONTRACT «Статус шага», «Свежесть»): записи шагов, статусы, сборка и слияние
 * `report.json`, проверка свежести отчёта для CI. Только чистые функции.
 */
import type { CheckResult, ContentReport, Lesson, LessonStep, ReportItem, ValidationStatus } from '../types';
import { stepHash } from './hash';

type LessonSummary = ContentReport['lessons'][number];

const RESULT_STATUS: Readonly<Record<CheckResult['result'], ValidationStatus | null>> = {
  fail: 'failed',
  unverifiable: 'unverifiable',
  pass: 'passed',
  skip: null,
};

/** Сводный статус: failed > unverifiable > passed > pending. */
export function combineStatus(statuses: readonly ValidationStatus[]): ValidationStatus {
  if (statuses.includes('failed')) return 'failed';
  if (statuses.includes('unverifiable')) return 'unverifiable';
  if (statuses.includes('pending')) return 'pending';
  return statuses.length > 0 ? 'passed' : 'pending';
}

/** Статус шага по проверкам; skip не влияет, без проверок — pending. */
export function stepStatus(checks: readonly CheckResult[]): ValidationStatus {
  const statuses = checks.map((c) => RESULT_STATUS[c.result]).filter((s): s is ValidationStatus => s !== null);
  if (checks.length > 0 && statuses.length === 0) return 'passed';
  return combineStatus(statuses);
}

export function stepRef(lessonId: string, n: number): string {
  return `${lessonId}#${n}`;
}

export function buildItem(lesson: Lesson, step: LessonStep, checks: readonly CheckResult[]): ReportItem {
  return {
    ref: stepRef(lesson.id, step.n),
    lessonId: lesson.id,
    step: step.n,
    game: lesson.game,
    position: step.position,
    ...(step.marks === undefined ? {} : { marks: step.marks }),
    title: step.title,
    hash: stepHash(step),
    status: stepStatus(checks),
    checks,
  };
}

/** Итог урока: шаги этого урока + V5. */
export function lessonEntry(lessonId: string, items: readonly ReportItem[], v5: CheckResult): LessonSummary {
  const own = items.filter((i) => i.lessonId === lessonId).map((i) => i.status);
  return { id: lessonId, status: combineStatus([...own, stepStatus([v5])]), v5 };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function sortItems(items: readonly ReportItem[]): readonly ReportItem[] {
  return [...items].sort((a, b) => byText(a.lessonId, b.lessonId) || a.step - b.step);
}

export function buildReport(input: ContentReport): ContentReport {
  return {
    checkedAt: input.checkedAt,
    tools: [...new Set(input.tools)].sort(byText),
    items: sortItems(input.items),
    lessons: [...input.lessons].sort((a, b) => byText(a.id, b.id)),
  };
}

/**
 * `--only`: записи уроков `onlyIds` берутся из свежего отчёта, остальные — из прежнего;
 * записи уроков, которых больше нет (не в `existingIds`), выбрасываются.
 */
export function mergeReport(
  previous: ContentReport | null,
  fresh: ContentReport,
  onlyIds: readonly string[],
  existingIds: readonly string[],
): ContentReport {
  const only = new Set(onlyIds);
  const exists = new Set(existingIds);
  const keep = (id: string): boolean => exists.has(id) && !only.has(id);
  return buildReport({
    checkedAt: fresh.checkedAt,
    tools: [...(previous?.tools ?? []), ...fresh.tools],
    items: [...(previous?.items.filter((i) => keep(i.lessonId)) ?? []), ...fresh.items],
    lessons: [...(previous?.lessons.filter((l) => keep(l.id)) ?? []), ...fresh.lessons],
  });
}

/** Лёгкая проверка формы прочитанного report.json. */
export function isContentReport(x: unknown): x is ContentReport {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  return typeof r.checkedAt === 'string' && Array.isArray(r.tools) && Array.isArray(r.items) && Array.isArray(r.lessons);
}

function stepFreshness(lesson: Lesson, byRef: ReadonlyMap<string, ReportItem>): readonly string[] {
  return lesson.steps.flatMap((s) => {
    const ref = stepRef(lesson.id, s.n);
    const item = byRef.get(ref);
    if (!item) return [`${ref}: шага нет в report.json — запустите npm run validate:content -- --only ${lesson.id}`];
    return item.hash === stepHash(s) ? [] : [`${ref}: хеш устарел — шаг изменён без перепроверки`];
  });
}

function approvedIssues(lesson: Lesson, report: ContentReport): readonly string[] {
  if (lesson.status !== 'approved') return [];
  const failed = report.items.filter((i) => i.lessonId === lesson.id && i.status === 'failed').map((i) => i.ref);
  const entry = report.lessons.find((l) => l.id === lesson.id);
  const steps = failed.map((ref) => `${ref}: approved урок, а шаг не прошёл проверку`);
  const missing = entry ? [] : [`${lesson.id}: approved урока нет в lessons отчёта`];
  const v5 = entry?.status === 'failed' && failed.length === 0 ? [`${lesson.id}: approved урок не прошёл проверку (${entry.v5.note ?? 'V5'})`] : [];
  return [...steps, ...missing, ...v5];
}

function staleIssues(lessons: readonly Lesson[], report: ContentReport): readonly string[] {
  const steps = new Set(lessons.flatMap((l) => l.steps.map((s) => stepRef(l.id, s.n))));
  const ids = new Set(lessons.map((l) => l.id));
  return [
    ...report.items.filter((i) => !steps.has(i.ref)).map((i) => `${i.ref}: в отчёте есть, а нет такого урока или шага`),
    ...report.lessons.filter((l) => !ids.has(l.id)).map((l) => `${l.id}: в lessons отчёта есть, а нет такого урока`),
  ];
}

/** Свежесть отчёта для CI (без движков). Пустой список — отчёт свежий. */
export function freshnessIssues(lessons: readonly Lesson[], report: ContentReport | null): readonly string[] {
  if (!report) {
    return lessons.length === 0 ? [] : [`нет report.json, а уроков ${lessons.length}: запустите npm run validate:content`];
  }
  const byRef = new Map(report.items.map((i) => [i.ref, i] as const));
  return [
    ...lessons.flatMap((l) => stepFreshness(l, byRef)),
    ...lessons.flatMap((l) => approvedIssues(l, report)),
    ...staleIssues(lessons, report),
  ];
}

/** Уроки approved, которые не прошли (для кода выхода скрипта). */
export function failedApproved(lessons: readonly Lesson[], report: ContentReport): readonly string[] {
  const failed = new Set(report.lessons.filter((l) => l.status === 'failed').map((l) => l.id));
  return lessons.filter((l) => l.status === 'approved' && failed.has(l.id)).map((l) => l.id);
}
