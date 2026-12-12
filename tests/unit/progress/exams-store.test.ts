import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openProgressStore, type ProgressStore } from '../../../src/progress/store';
import { recordResult } from '../../../src/progress/service';
import type { ExamRecord } from '../../../src/progress/types';
import type { DraughtsPuzzle } from '../../../src/puzzles/types';

let counter = 0;
const opened: ProgressStore[] = [];

async function freshStore(): Promise<ProgressStore> {
  const store = await openProgressStore(`exams-store-${++counter}-${Date.now()}`);
  opened.push(store);
  return store;
}

afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
});

const rec = (score: number, passed: boolean, day = '2026-12-12', at = 1000): ExamRecord => ({ day, at, score, size: 10, passed });

describe('ProgressStore: экзамены', () => {
  it('начало экзамена пишется несданным, итог его заменяет; очки — только за сданный', async () => {
    const s = await freshStore();
    expect(await s.recordExam('chess.c1.s0', rec(0, false), 50)).toBe(true);
    expect(await s.points()).toBe(0);
    expect(await s.recordExam('chess.c1.s0', rec(9, true, '2026-12-12', 2000), 50)).toBe(true);
    expect(await s.points()).toBe(50);
    expect(await s.exams()).toEqual({ 'chess.c1.s0': rec(9, true, '2026-12-12', 2000) });
  });

  it('сданный экзамен не перезаписывается и очки второй раз не даёт', async () => {
    const s = await freshStore();
    await s.recordExam('russian.c1.s0', rec(8, true), 50);
    expect(await s.recordExam('russian.c1.s0', rec(0, false, '2026-12-13'), 50)).toBe(false);
    expect(await s.recordExam('russian.c1.s0', rec(10, true, '2026-12-13'), 50)).toBe(false);
    expect(await s.points()).toBe(50);
    expect((await s.exams())['russian.c1.s0']?.score).toBe(8);
  });

  it('очки и уроки не путаются с записями экзаменов', async () => {
    const s = await freshStore();
    await s.addPoints(7);
    await s.completeLesson('chess.R05.L1', 20, 5);
    await s.recordExam('chess.c1.s1', rec(3, false), 50);
    expect(await s.points()).toBe(27);
    expect(await s.lessons()).toEqual({ 'chess.R05.L1': 5 });
    expect(Object.keys(await s.exams())).toEqual(['chess.c1.s1']);
  });

  it('неверные id и записи отвергаются', async () => {
    const s = await freshStore();
    await expect(s.recordExam('chess.T06', rec(1, false), 0)).rejects.toThrow();
    await expect(s.recordExam('chess.c1.s0', { ...rec(1, false), score: 11 }, 0)).rejects.toThrow();
    await expect(s.recordExam('chess.c1.s0', rec(1, false), Number.NaN)).rejects.toThrow();
    expect(await s.exams()).toEqual({});
  });

  it('экспорт несёт экзамены, импорт их возвращает; старый файл без поля читается', async () => {
    const s = await freshStore();
    await s.recordExam('international.c1.s0', rec(6, false), 50);
    const file = JSON.parse(JSON.stringify(await s.exportFile()));
    expect(file.exams).toEqual({ 'international.c1.s0': rec(6, false) });

    const t = await freshStore();
    await t.importFile(file);
    expect(await t.exams()).toEqual({ 'international.c1.s0': rec(6, false) });

    const { exams: _drop, ...old } = file;
    await t.importFile(old);
    expect(await t.exams()).toEqual({});
  });

  it('импорт отвергает чужой id экзамена', async () => {
    const s = await freshStore();
    const file = JSON.parse(JSON.stringify(await s.exportFile()));
    await expect(s.importFile({ ...file, exams: { 'chess.rules': rec(1, false) } })).rejects.toThrow(/экзамена/);
  });

  it('импорт отвергает «сдан» при нулевом результате', async () => {
    const s = await freshStore();
    const file = JSON.parse(JSON.stringify(await s.exportFile()));
    await expect(s.importFile({ ...file, exams: { 'chess.c1.s0': rec(0, true) } })).rejects.toThrow(/passed/);
    expect(await s.exams()).toEqual({});
  });
});

describe('recordResult: задача экзамена', () => {
  const puzzle: DraughtsPuzzle = {
    id: 'gen:russian:must-capture:001',
    game: 'russian',
    fen: 'W:W21:B17',
    solution: ['c3:e5'],
    rating: 900,
    motif: 'must-capture',
    task: '',
    hint: '',
    source: { kind: 'generated' },
  };

  it('без очков, но с рейтингом и реваншем при провале', async () => {
    const s = await freshStore();
    const clean = await recordResult(s, { item: { puzzle, context: 'exam' }, outcome: 'clean', hintLevel: 0, durationMs: 1 }, new Date(1000));
    expect(clean).toEqual({ points: 0, cleared: false, rated: true });
    const other = { ...puzzle, id: 'gen:russian:must-capture:002' };
    await recordResult(s, { item: { puzzle: other, context: 'exam' }, outcome: 'failed', hintLevel: 0, durationMs: 1 }, new Date(2000));
    expect((await s.cards('russian')).map((c) => c.originPuzzleId)).toEqual([other.id]);
    expect(await s.points()).toBe(0);
    expect((await s.attempts('russian')).map((a) => a.context)).toEqual(['exam', 'exam']);
  });
});
