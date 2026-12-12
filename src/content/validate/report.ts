/**
 * Отчёт проверки (CONTRACT «Статус шага», «Свежесть»): записи шагов, статусы, сборка и слияние
 * `report.json`, перенос вердиктов движка при прогоне без Stockfish, проверка свежести для CI.
 * Только чистые функции.
 */
import type { CheckResult, ContentReport, Lesson, LessonStep, ReportItem, ValidationStatus } from '../types';
import { type LessonInputs, lessonHash, stepHash } from './hash';

/** Итог урока в отчёте + хеш его входов (журнал, карточки, тема): V1/V5 зависят от них. */
export interface LessonSummary {
  readonly id: string;
  readonly status: ValidationStatus;
  readonly v5: CheckResult;
  readonly hash: string;
}

/** report.json валидатора: ContentReport, где у итогов уроков есть hash. */
export interface ValidatorReport extends ContentReport {
  readonly lessons: readonly LessonSummary[];
}

/** Метка `by` проверки V3/V4, которая не выполнялась, потому что не найден Stockfish. */
export const NO_ENGINE_BY = 'stockfish: нет';
const ENGINE_CHECKS: ReadonlySet<CheckResult['id']> = new Set(['V3-solution', 'V4-claims']);

/** Шахматная V3/V4 не выполнялась из-за отсутствия Stockfish. */
export function isNoEngine(c: CheckResult): boolean {
  return ENGINE_CHECKS.has(c.id) && c.result === 'unverifiable' && c.by === NO_ENGINE_BY;
}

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
    hash: stepHash(step, lesson.game),
    status: stepStatus(checks),
    checks,
  };
}

/** Итог урока: шаги этого урока + V5; hash — хеш входов урока (lessonHash). */
export function lessonEntry(lessonId: string, items: readonly ReportItem[], v5: CheckResult, hash: string): LessonSummary {
  const own = items.filter((i) => i.lessonId === lessonId).map((i) => i.status);
  return { id: lessonId, status: combineStatus([...own, stepStatus([v5])]), v5, hash };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function sortItems(items: readonly ReportItem[]): readonly ReportItem[] {
  return [...items].sort((a, b) => byText(a.lessonId, b.lessonId) || a.step - b.step);
}

export function buildReport(input: ValidatorReport): ValidatorReport {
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
  previous: ValidatorReport | null,
  fresh: ValidatorReport,
  onlyIds: readonly string[],
  existingIds: readonly string[],
): ValidatorReport {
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

/** Прежняя проверка того же id с вердиктом движка (pass/fail) — для шага с тем же хешем. */
function previousVerdict(prev: ReportItem | undefined, check: CheckResult): CheckResult {
  if (!prev || !isNoEngine(check)) return check;
  const old = prev.checks.find((c) => c.id === check.id);
  return old && (old.result === 'pass' || old.result === 'fail') ? old : check;
}

/**
 * Прогон без Stockfish (--allow-no-engine) не затирает прежние вердикты движка: для шага с тем же хешем
 * проверка «Stockfish не найден» заменяется прежней pass/fail. Статусы шагов и уроков пересчитываются.
 */
export function preserveEngineVerdicts(fresh: ValidatorReport, previous: ValidatorReport | null): ValidatorReport {
  if (!previous) return fresh;
  const before = new Map(previous.items.map((i) => [i.ref, i] as const));
  const items = fresh.items.map((item) => {
    const prev = before.get(item.ref);
    const same = prev?.hash === item.hash ? prev : undefined;
    const checks = item.checks.map((c) => previousVerdict(same, c));
    return { ...item, checks, status: stepStatus(checks) };
  });
  const lessons = fresh.lessons.map((l) => lessonEntry(l.id, items, l.v5, l.hash));
  return { ...fresh, items, lessons };
}

/** Лёгкая проверка формы прочитанного report.json. */
export function isContentReport(x: unknown): x is ValidatorReport {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Record<string, unknown>;
  return typeof r.checkedAt === 'string' && Array.isArray(r.tools) && Array.isArray(r.items) && Array.isArray(r.lessons);
}

function stepFreshness(lesson: Lesson, byRef: ReadonlyMap<string, ReportItem>): readonly string[] {
  return lesson.steps.flatMap((s) => {
    const ref = stepRef(lesson.id, s.n);
    const item = byRef.get(ref);
    if (!item) return [`${ref}: шага нет в report.json — запустите npm run validate:content -- --only ${lesson.id}`];
    return item.hash === stepHash(s, lesson.game) ? [] : [`${ref}: хеш устарел — шаг изменён без перепроверки`];
  });
}

function noEngineRefs(lessonId: string, report: ContentReport): readonly string[] {
  return report.items.filter((i) => i.lessonId === lessonId && i.checks.some(isNoEngine)).map((i) => i.ref);
}

function approvedIssues(lesson: Lesson, report: ValidatorReport): readonly string[] {
  if (lesson.status !== 'approved') return [];
  const failed = report.items.filter((i) => i.lessonId === lesson.id && i.status === 'failed').map((i) => i.ref);
  const entry = report.lessons.find((l) => l.id === lesson.id);
  const steps = failed.map((ref) => `${ref}: approved урок, а шаг не прошёл проверку`);
  const engine = noEngineRefs(lesson.id, report).map((ref) => `${ref}: approved урок, а Stockfish его не проверял (прогон без движка)`);
  const missing = entry ? [] : [`${lesson.id}: approved урока нет в lessons отчёта`];
  const v5 = entry?.status === 'failed' && failed.length === 0 ? [`${lesson.id}: approved урок не прошёл проверку (${entry.v5.note ?? 'V5'})`] : [];
  return [...steps, ...engine, ...missing, ...v5];
}

function inputIssues(lessons: readonly Lesson[], report: ValidatorReport, inputs: LessonInputs): readonly string[] {
  const byId = new Map(report.lessons.map((l) => [l.id, l] as const));
  return lessons.flatMap((l) => {
    const entry = byId.get(l.id);
    return entry && entry.hash !== lessonHash(l, inputs)
      ? [`${l.id}: входы урока (журнал, карточки источников, тема, sources, статус) изменены без перепроверки`]
      : [];
  });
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
export function freshnessIssues(lessons: readonly Lesson[], report: ValidatorReport | null, inputs: LessonInputs): readonly string[] {
  if (!report) {
    return lessons.length === 0 ? [] : [`нет report.json, а уроков ${lessons.length}: запустите npm run validate:content`];
  }
  const byRef = new Map(report.items.map((i) => [i.ref, i] as const));
  return [
    ...lessons.flatMap((l) => stepFreshness(l, byRef)),
    ...inputIssues(lessons, report, inputs),
    ...lessons.flatMap((l) => approvedIssues(l, report)),
    ...staleIssues(lessons, report),
  ];
}

/** Уроки approved, которые не прошли или шахматные шаги которых Stockfish не проверял (код выхода 1). */
export function failedApproved(lessons: readonly Lesson[], report: ContentReport): readonly string[] {
  const failed = new Set(report.lessons.filter((l) => l.status === 'failed').map((l) => l.id));
  const bad = (l: Lesson): boolean => failed.has(l.id) || noEngineRefs(l.id, report).length > 0;
  return lessons.filter((l) => l.status === 'approved' && bad(l)).map((l) => l.id);
}
