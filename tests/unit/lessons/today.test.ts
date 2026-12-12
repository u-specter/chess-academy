import { describe, expect, it } from 'vitest';
import type { Lesson, Topic } from '../../../src/content/types';
import type { CatalogLesson } from '../../../src/lessons/catalog';
import { buildCourse } from '../../../src/lessons/course';
import { examId } from '../../../src/lessons/structure';
import { currentStage, dailyProgress, revancheSummary } from '../../../src/lessons/today';
import { openCard } from '../../../src/progress/revanche';
import type { Attempt, ExamRecord } from '../../../src/progress/types';
import type { Puzzle } from '../../../src/puzzles/types';

function topic(id: string, stage: string, level: string, extra: Partial<Topic> = {}): Topic {
  const game = id.split('.')[0] as Topic['game'];
  return { id, game, stage: `${game}.${stage}`, title: id, goal: '', level, lessonIds: [], status: 'draft', ...extra };
}

function entry(id: string): CatalogLesson {
  const [game, t] = id.split('.');
  const lesson = { id, topic: `${game}.${t}`, game, title: id, steps: [], sources: [], provenanceId: 'p', status: 'draft' } as unknown as Lesson;
  return { lesson, topic: null, verified: true, sources: [] };
}

const practice = { source: 'generated' as const, motifs: ['a'], size: 4 };
const TOPICS = [
  topic('chess.R1', 'rules', 'У0', { practice }),
  topic('chess.R2', 'rules', 'У0'),
  topic('chess.T1', 'tactics', 'У1', { practice }),
];
const CATALOG = [entry('chess.R1.l'), entry('chess.R2.l'), entry('chess.T1.l')];
const TODAY = '2026-12-12';
const passed: ExamRecord = { day: TODAY, at: 1, score: 9, size: 10, passed: true };
const failed: ExamRecord = { day: TODAY, at: 1, score: 3, size: 10, passed: false };

const stageOf = (completed: Record<string, number>, records: Record<string, ExamRecord> = {}): number | undefined =>
  currentStage(buildCourse('chess', TOPICS, CATALOG, completed, { records, today: TODAY }))?.stage.n;

describe('currentStage', () => {
  it('этап темы «сейчас»', () => {
    expect(stageOf({})).toBe(0);
    expect(stageOf({ 'chess.R1.l': 1, 'chess.R2.l': 1 })).toBe(1);
  });

  it('сданный экзамен пропускает этап: путь показывает следующий', () => {
    expect(stageOf({}, { [examId('chess', 1, 0)]: passed })).toBe(1);
  });

  it('темы пройдены, экзамен не сдан — этап остаётся на пути, пока не сдан следующий', () => {
    const all = { 'chess.R1.l': 1, 'chess.R2.l': 1, 'chess.T1.l': 1 };
    expect(stageOf(all, { [examId('chess', 1, 0)]: failed })).toBe(0);
    expect(stageOf(all, { [examId('chess', 1, 0)]: passed })).toBe(1);
  });

  it('всё сдано — последний этап с темами', () => {
    const all = { 'chess.R1.l': 1, 'chess.R2.l': 1, 'chess.T1.l': 1 };
    expect(stageOf(all, { [examId('chess', 1, 0)]: passed, [examId('chess', 1, 1)]: passed })).toBe(1);
  });

  it('нет тем — null', () => {
    expect(currentStage(buildCourse('international', [], [], {}))).toBeNull();
  });
});

const attempt = (game: Attempt['game'], day: string, context: Attempt['context']): Attempt => ({
  game,
  puzzleId: `${game}-${day}-${context}`,
  context,
  day,
  at: 0,
  durationMs: 0,
  outcome: 'clean',
  hintLevel: 0,
  rated: false,
});

describe('dailyProgress', () => {
  it('считает задачи игры за сегодня, кроме экзамена', () => {
    const list = [
      attempt('chess', TODAY, 'daily'),
      attempt('chess', TODAY, 'revanche'),
      attempt('chess', TODAY, 'exam'),
      attempt('chess', '2026-12-11', 'daily'),
      attempt('russian', TODAY, 'daily'),
    ];
    expect(dailyProgress(list, 'chess', TODAY)).toEqual({ solved: 2, size: 10 });
  });
});

describe('revancheSummary', () => {
  const puzzle = (id: string, game: Puzzle['game'] = 'chess'): Puzzle => ({ id, game, motif: 'fork', rating: 1000 }) as unknown as Puzzle;

  it('просроченные и все активные ошибки своей игры', () => {
    const now = new Date(2026, 11, 12, 12);
    const yesterday = new Date(2026, 11, 11, 12);
    const due = openCard(puzzle('a'), yesterday);
    const later = { ...openCard(puzzle('b'), now), fsrs: { ...openCard(puzzle('b'), now).fsrs, due: new Date(2026, 11, 20).getTime() } };
    const cleared = { ...openCard(puzzle('c'), yesterday), status: 'cleared' as const };
    const other = openCard(puzzle('d', 'russian'), yesterday);
    expect(revancheSummary([due, later, cleared, other], [], 'chess', now)).toEqual({ due: 1, active: 2 });
  });

  it('просроченных больше дневного предела — показываем столько, сколько даст серия сегодня', () => {
    const now = new Date(2026, 11, 12, 12);
    const yesterday = new Date(2026, 11, 11, 12);
    const many = Array.from({ length: 25 }, (_, i) => openCard(puzzle(`p${i}`), yesterday));
    expect(revancheSummary(many, [], 'chess', now).due).toBe(10);
    const played = Array.from({ length: 4 }, () => attempt('chess', TODAY, 'revanche'));
    expect(revancheSummary(many, played, 'chess', now)).toEqual({ due: 6, active: 25 });
  });
});
