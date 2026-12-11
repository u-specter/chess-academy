// @vitest-environment node
/// <reference types="node" />
/**
 * Свежесть отчёта проверки (CONTRACT «Свежесть», CI без Stockfish):
 * каждый шаг каждого урока из src/content/data/lessons есть в report.json с тем же хешем,
 * у approved уроков нет failed шагов, в отчёте нет записей уроков, которых уже нет.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentReport, Lesson } from '../../../src/content/types';
import { lessonIssues } from '../../../src/content/validate/schema';
import { freshnessIssues, isContentReport } from '../../../src/content/validate/report';
import { FIXTURE_DATA, jsonFiles, readJson } from './fixtures/load';

const DATA = join(__dirname, '../../../src/content/data');
const LESSONS_DIR = join(DATA, 'lessons');
const REPORT = join(DATA, 'report.json');

const files = jsonFiles(LESSONS_DIR);
const lessons = files.map((f) => f.data).filter((x): x is Lesson => lessonIssues(x).length === 0);

function readReport(): ContentReport | null {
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
    expect(freshnessIssues(fixtureLessons, null).length).toBeGreaterThan(0);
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
    expect(freshnessIssues(lessons, report)).toEqual([]);
  });

  it('записи отчёта ⊆ уроков, и у каждого урока есть итог в lessons', () => {
    const report = readReport() ?? { checkedAt: '', tools: [], items: [], lessons: [] };
    const ids = new Set(lessons.map((l) => l.id));
    expect(report.items.filter((i) => !ids.has(i.lessonId)).map((i) => i.ref)).toEqual([]);
    expect(report.lessons.filter((l) => !ids.has(l.id)).map((l) => l.id)).toEqual([]);
    const summarized = new Set(report.lessons.map((l) => l.id));
    expect(lessons.filter((l) => !summarized.has(l.id)).map((l) => l.id)).toEqual([]);
    expect(report.items.length).toBe(lessons.reduce((n, l) => n + l.steps.length, 0));
  });
});
