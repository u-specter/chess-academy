import { describe, expect, it } from 'vitest';
import type { Topic } from '../../../src/content/types';
import { EXAM_PASS, EXAM_SIZE, buildExam, examId, examStatus, examTopics, parseExamId } from '../../../src/lessons/exam';
import type { ExamRecord } from '../../../src/progress/types';
import type { DraughtsPuzzle, Puzzle } from '../../../src/puzzles/types';
import TOPICS from '../../../src/content/data/topics.json';
import CHESS from '../../../src/puzzles/data/chess.json';
import RUSSIAN from '../../../src/puzzles/data/russian.json';
import INTERNATIONAL from '../../../src/puzzles/data/international.json';

const topics = TOPICS as unknown as Topic[];

function topic(id: string, stage: string, motifs: string[], ratingMax?: number): Topic {
  return {
    id,
    game: 'russian',
    stage: `russian.${stage}`,
    title: id,
    goal: '',
    level: 'L0',
    lessonIds: [],
    status: 'draft',
    practice: { source: 'generated', motifs, size: 10, ...(ratingMax ? { ratingMax } : {}) },
  };
}

function puzzle(id: string, motif: string, rating: number): DraughtsPuzzle {
  return { id, game: 'russian', fen: '', solution: [], rating, motif, task: '', hint: '', source: { kind: 'generated' } };
}

const many = (motif: string, n: number, base = 900): DraughtsPuzzle[] =>
  Array.from({ length: n }, (_, i) => puzzle(`${motif}:${i}`, motif, base + i * 10));

describe('id экзамена', () => {
  it('собирается и разбирается обратно', () => {
    expect(examId('chess', 1, 0)).toBe('chess.c1.s0');
    expect(parseExamId('international.c2.s4')).toEqual({ game: 'international', circle: 2, stage: 4 });
    expect(parseExamId('chess.T06')).toBeNull();
    expect(parseExamId('go.c1.s0')).toBeNull();
  });
});

describe('examTopics', () => {
  it('темы этапа и круга, у которых есть практика', () => {
    expect(examTopics(topics, 'chess.c1.s0').map((t) => t.id)).toEqual(['chess.R03', 'chess.R05', 'chess.R10', 'chess.R11']);
    expect(examTopics(topics, 'chess.c1.s1').map((t) => t.id)).toEqual(['chess.T01', 'chess.T02', 'chess.T06']);
    expect(examTopics(topics, 'chess.c1.s2')).toEqual([]);
    expect(examTopics(topics, 'nonsense')).toEqual([]);
  });
});

describe('buildExam', () => {
  it('по кругу из всех тем, без двух одинаковых мотивов подряд', () => {
    const list = [topic('A', 'rules', ['a']), topic('B', 'rules', ['b']), topic('C', 'rules', ['c'])];
    const pack = [...many('a', 10), ...many('b', 10), ...many('c', 10)];
    const exam = buildExam(list, pack, 1000, new Set());
    expect(exam).toHaveLength(EXAM_SIZE);
    const motifs = exam.map((p) => p.motif);
    expect(new Set(motifs)).toEqual(new Set(['a', 'b', 'c']));
    motifs.slice(1).forEach((m, i) => expect(m).not.toBe(motifs[i]));
  });

  it('берёт задачи ближе к рейтингу ученика и соблюдает ratingMax темы', () => {
    const list = [topic('A', 'rules', ['a'], 950)];
    const pack = many('a', 20, 800); // 800…990
    const exam = buildExam(list, pack, 940, new Set(), 3);
    expect(exam.map((p) => p.rating).sort()).toEqual([930, 940, 950]);
  });

  it('сначала нерешённые, но при нехватке берёт и уже решённые', () => {
    const list = [topic('A', 'rules', ['a'])];
    const pack = many('a', 12);
    const seen = new Set(pack.slice(0, 8).map((p) => p.id));
    const exam = buildExam(list, pack, 900, seen);
    expect(exam).toHaveLength(10);
    expect(exam.slice(0, 4).every((p) => !seen.has(p.id))).toBe(true);
  });

  it('общий мотив двух тем не даёт повторов задач', () => {
    const list = [topic('A', 'rules', ['a']), topic('B', 'rules', ['a'])];
    const exam = buildExam(list, many('a', 6), 900, new Set());
    expect(new Set(exam.map((p) => p.id)).size).toBe(exam.length);
    expect(exam).toHaveLength(6);
  });

  it('детерминирован', () => {
    const list = [topic('A', 'rules', ['a']), topic('B', 'rules', ['b'])];
    const pack = [...many('a', 10), ...many('b', 10)];
    expect(buildExam(list, pack, 1000, new Set())).toEqual(buildExam(list, pack, 1000, new Set()));
  });

  it('на настоящих пакетах каждый экзамен круга 1 собирается из 10 задач', () => {
    const packs: Record<string, readonly Puzzle[]> = {
      chess: CHESS as unknown as Puzzle[],
      russian: RUSSIAN as unknown as Puzzle[],
      international: INTERNATIONAL as unknown as Puzzle[],
    };
    for (const id of ['chess.c1.s0', 'chess.c1.s1', 'russian.c1.s0', 'international.c1.s0']) {
      const game = id.split('.')[0]!;
      const exam = buildExam(examTopics(topics, id), packs[game]!, 1500, new Set());
      expect(exam, id).toHaveLength(EXAM_SIZE);
      expect(exam.every((p) => p.game === game), id).toBe(true);
    }
  });
});

describe('examStatus', () => {
  const rec = (passed: boolean, day: string): ExamRecord => ({ day, at: 0, score: passed ? EXAM_PASS : 0, size: EXAM_SIZE, passed });

  it('нет записи — открыт; сдан — сдан; не сдан сегодня — пересдача завтра; вчера — снова открыт', () => {
    expect(examStatus(undefined, '2026-12-12')).toBe('open');
    expect(examStatus(rec(true, '2026-12-12'), '2026-12-12')).toBe('passed');
    expect(examStatus(rec(false, '2026-12-12'), '2026-12-12')).toBe('retake');
    expect(examStatus(rec(false, '2026-12-11'), '2026-12-12')).toBe('open');
  });

  it('порог по умолчанию — 8 из 10 (вопрос Q9 владельцу)', () => {
    expect([EXAM_PASS, EXAM_SIZE]).toEqual([8, 10]);
  });
});
