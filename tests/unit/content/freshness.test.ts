// @vitest-environment node
/// <reference types="node" />
/**
 * Свежесть отчёта проверки (CONTRACT «Свежесть», CI без Stockfish):
 * каждый шаг каждого урока из src/content/data/lessons есть в report.json с тем же хешем,
 * входы урока (журнал, карточки, тема) не менялись после проверки, у approved уроков нет failed шагов
 * и шагов без Stockfish, в отчёте нет записей уроков, которых уже нет.
 * V1 и V5 не требуют движка — они перепроверяются здесь же на настоящих данных.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lesson, Provenance, Source, Topic } from '../../../src/content/types';
import type { LessonInputs } from '../../../src/content/validate/hash';
import { checkLicense } from '../../../src/content/validate/license';
import { checkSchema, isProvenance, isSource, isTopic, lessonIssues } from '../../../src/content/validate/schema';
import { freshnessIssues, isContentReport, type ValidatorReport } from '../../../src/content/validate/report';
import { FIXTURE_DATA, jsonFiles, readJson } from './fixtures/load';

const DATA = join(__dirname, '../../../src/content/data');
const LESSONS_DIR = join(DATA, 'lessons');
const REPORT = join(DATA, 'report.json');

const files = jsonFiles(LESSONS_DIR);
const lessons = files.map((f) => f.data).filter((x): x is Lesson => lessonIssues(x).length === 0);

function readList<T>(name: string, guard: (x: unknown) => x is T): readonly T[] {
  const path = join(DATA, name);
  if (!existsSync(path)) return [];
  const x = readJson(path);
  return Array.isArray(x) ? x.filter(guard) : [];
}

const topics: readonly Topic[] = readList('topics.json', isTopic);
const sources: readonly Source[] = readList('sources.json', isSource);
const provenance = new Map(
  jsonFiles(join(DATA, 'provenance'))
    .map((f) => f.data)
    .filter((x): x is Provenance => isProvenance(x))
    .map((p) => [p.id, p] as const),
);
const inputs: LessonInputs = { topics, sources, provenance };

function readReport(): ValidatorReport | null {
  if (!existsSync(REPORT)) return null;
  const x = readJson(REPORT);
  if (!isContentReport(x)) throw new Error('report.json есть, но это не ContentReport');
  return x;
}

describe('свежесть report.json', () => {
  it('каталог уроков на месте', () => {
    expect(existsSync(LESSONS_DIR)).toBe(true);
  });

  it('проверка свежести не пустышка: на фикстурах без отчёта она ругается', () => {
    const fixtureLessons = jsonFiles(join(FIXTURE_DATA, 'lessons')).map((f) => f.data as Lesson);
    expect(fixtureLessons.length).toBeGreaterThan(0);
    expect(freshnessIssues(fixtureLessons, null, inputs).length).toBeGreaterThan(0);
  });

  it('каждый файл урока — урок по схеме V1, имя файла = id', () => {
    const broken = files.flatMap((f) => {
      const issues = lessonIssues(f.data);
      const id = (f.data as { id?: unknown }).id;
      const name = issues.length === 0 && f.file !== `${String(id)}.json` ? [`${f.file}: имя файла не совпадает с id ${String(id)}`] : [];
      return [...issues.map((s) => `${f.file}: ${s}`), ...name];
    });
    expect(broken).toEqual([]);
  });

  it('report.json есть, если есть уроки, и он свежий', () => {
    const report = readReport();
    if (lessons.length > 0 && report === null) {
      throw new Error(`Уроков ${lessons.length}, а src/content/data/report.json нет: запустите npm run validate:content`);
    }
    expect(freshnessIssues(lessons, report, inputs)).toEqual([]);
  });

  it('V1 и V5 на настоящих данных: совпадают с отчётом, у approved — pass', () => {
    const report = readReport();
    const lessonIds = lessons.map((l) => l.id);
    const mismatches = lessons.flatMap((l) => {
      const v1 = l.steps.map((s, i) => ({ ref: `${l.id}#${s.n}`, check: checkSchema(l, i, { topics, lessonIds, fileName: `${l.id}.json` }) }));
      const v5 = checkLicense(l, sources, provenance.get(l.provenanceId));
      const approved = l.status === 'approved'
        ? [...v1.filter((x) => x.check.result !== 'pass').map((x) => `${x.ref} V1: ${x.check.note ?? ''}`), ...(v5.result === 'pass' ? [] : [`${l.id} V5: ${v5.note ?? ''}`])]
        : [];
      const stale = report === null ? [] : [
        ...v1.filter((x) => report.items.find((i) => i.ref === x.ref)?.checks.find((c) => c.id === 'V1-schema')?.result !== x.check.result).map((x) => `${x.ref}: V1 в отчёте устарела`),
        ...(report.lessons.find((e) => e.id === l.id)?.v5.result === v5.result ? [] : [`${l.id}: V5 в отчёте устарела`]),
      ];
      return [...approved, ...stale];
    });
    expect(mismatches).toEqual([]);
  });

  it('записи отчёта ⊆ уроков, и у каждого урока есть итог в lessons', () => {
    const report: ValidatorReport = readReport() ?? { checkedAt: '', tools: [], items: [], lessons: [] };
    const ids = new Set(lessons.map((l) => l.id));
    expect(report.items.filter((i) => !ids.has(i.lessonId)).map((i) => i.ref)).toEqual([]);
    expect(report.lessons.filter((l) => !ids.has(l.id)).map((l) => l.id)).toEqual([]);
    const summarized = new Set(report.lessons.map((l) => l.id));
    expect(lessons.filter((l) => !summarized.has(l.id)).map((l) => l.id)).toEqual([]);
    expect(report.items.length).toBe(lessons.reduce((n, l) => n + l.steps.length, 0));
  });
});
