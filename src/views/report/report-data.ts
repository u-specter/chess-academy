/**
 * Данные страницы «Отчёт проверки». Только JSON и типы — модули валидатора (Node) сюда не попадают.
 * Файлы грузятся по требованию: пока валидатор не запускался, отчёта может не быть.
 */
import type { ContentReport, Lesson, PackReport, ReportItem, ValidationStatus } from '../../content/types';

const REPORT = import.meta.glob<unknown>('../../content/data/report.json', { import: 'default' });
const PACK = import.meta.glob<unknown>('../../content/data/pack-report.json', { import: 'default' });
const LESSONS = import.meta.glob<unknown>('../../content/data/lessons/*.json', { import: 'default' });

export interface LessonGroup {
  readonly id: string;
  readonly title: string;
  readonly lessonStatus: 'draft' | 'approved' | 'unknown';
  readonly status: ValidationStatus;
  readonly v5Note: string;
  readonly items: readonly ReportItem[];
}

export interface ReportData {
  readonly report: ContentReport | null;
  readonly pack: PackReport | null;
  readonly groups: readonly LessonGroup[];
}

async function loadOne(map: Record<string, () => Promise<unknown>>): Promise<unknown> {
  const load = Object.values(map)[0];
  return load ? load() : null;
}

function isReport(x: unknown): x is ContentReport {
  return typeof x === 'object' && x !== null && Array.isArray((x as ContentReport).items) && Array.isArray((x as ContentReport).lessons);
}

function isPack(x: unknown): x is PackReport {
  return typeof x === 'object' && x !== null && typeof (x as PackReport).total === 'number' && Array.isArray((x as PackReport).removed);
}

function isLesson(x: unknown): x is Lesson {
  return typeof x === 'object' && x !== null && typeof (x as Lesson).id === 'string' && typeof (x as Lesson).title === 'string';
}

export async function loadReportData(): Promise<ReportData> {
  const [rawReport, rawPack, rawLessons] = await Promise.all([
    loadOne(REPORT),
    loadOne(PACK),
    Promise.all(Object.values(LESSONS).map((load) => load())),
  ]);
  const report = isReport(rawReport) ? rawReport : null;
  const pack = isPack(rawPack) ? rawPack : null;
  const lessons = new Map(rawLessons.filter(isLesson).map((l) => [l.id, l]));
  return { report, pack, groups: report ? groupItems(report, lessons) : [] };
}

function groupItems(report: ContentReport, lessons: ReadonlyMap<string, Lesson>): LessonGroup[] {
  return report.lessons.map((l) => {
    const lesson = lessons.get(l.id);
    return {
      id: l.id,
      title: lesson?.title ?? l.id,
      lessonStatus: lesson?.status ?? 'unknown',
      status: l.status,
      v5Note: l.v5.result === 'pass' ? '' : (l.v5.note ?? ''),
      items: report.items.filter((i) => i.lessonId === l.id).sort((a, b) => a.step - b.step),
    };
  });
}

export const STATUS_TEXT: Readonly<Record<ValidationStatus, string>> = {
  passed: 'Прошла',
  failed: 'Не прошла',
  unverifiable: 'Не проверено движком',
  pending: 'Ждёт проверки',
};

export const CHECK_TEXT: Readonly<Record<string, string>> = {
  'V1-schema': 'Схема',
  'V2-legal': 'Легальность',
  'V3-solution': 'Решение',
  'V4-claims': 'Утверждения',
  'V5-license': 'Лицензия и происхождение',
};

export const RESULT_TEXT: Readonly<Record<string, string>> = {
  pass: 'да',
  fail: 'нет',
  unverifiable: 'нечем проверить',
  skip: 'не нужно',
};
