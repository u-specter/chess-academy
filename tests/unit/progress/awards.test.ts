import { describe, expect, it } from 'vitest';
import { awards, longestCleanRun, weekGoalEverReached, type AwardInput } from '../../../src/progress/awards';
import type { Attempt, Outcome, ReviewCard } from '../../../src/progress/types';

function attempt(at: number, outcome: Outcome): Attempt {
  return { game: 'chess', puzzleId: `p${at}`, context: 'daily', day: '2026-12-10', at, durationMs: 1, outcome, hintLevel: 0, rated: true };
}

const EMPTY: AwardInput = { attempts: [], lessons: {}, exams: {}, cards: [], active: [], weekGoal: 5 };
const earned = (input: AwardInput): string[] => awards(input).filter((a) => a.earned).map((a) => a.id);

describe('longestCleanRun', () => {
  it('ряд по времени, подсказка или ошибка его обрывает', () => {
    const list = [attempt(3, 'clean'), attempt(1, 'clean'), attempt(2, 'hinted'), attempt(4, 'clean'), attempt(5, 'failed')];
    expect(longestCleanRun(list)).toBe(2);
  });
});

describe('weekGoalEverReached', () => {
  it('нужна одна неделя (с понедельника) с целью; дни разных недель не складываются', () => {
    expect(weekGoalEverReached(['2026-12-12', '2026-12-13', '2026-12-14'], 3)).toBe(false);
    expect(weekGoalEverReached(['2026-12-07', '2026-12-08', '2026-12-13'], 3)).toBe(true);
  });
});

describe('awards', () => {
  it('без занятий ничего не получено, список постоянный', () => {
    expect(earned(EMPTY)).toEqual([]);
    expect(awards(EMPTY).map((a) => a.id)).toEqual([
      'first-lesson', 'first-clean', 'streak-3', 'streak-7', 'clean-10', 'revanche', 'week-goal', 'exam-rules', 'exam-tactics',
    ]);
  });

  it('урок, задача с первого раза и серия 3 дня', () => {
    const input = {
      ...EMPTY,
      lessons: { 'chess.R05.L1': 1 },
      attempts: [attempt(1, 'clean')],
      active: ['2026-12-08', '2026-12-09', '2026-12-10'],
    };
    expect(earned(input)).toEqual(['first-lesson', 'first-clean', 'streak-3']);
  });

  it('10 подряд с первого раза, отыгранный реванш, цель недели', () => {
    const input = {
      ...EMPTY,
      attempts: Array.from({ length: 10 }, (_, i) => attempt(i, 'clean')),
      cards: [{ status: 'cleared' } as ReviewCard],
      active: ['2026-12-07', '2026-12-08'],
      weekGoal: 2,
    };
    expect(earned(input)).toEqual(['first-clean', 'clean-10', 'revanche', 'week-goal']);
  });

  it('экзамены: по этапу 0 и этапу 1 любой игры; несданный не считается', () => {
    const rec = (passed: boolean) => ({ day: '2026-12-10', at: 1, score: passed ? 9 : 3, size: 10, passed });
    expect(earned({ ...EMPTY, exams: { 'russian.c1.s0': rec(true), 'chess.c1.s1': rec(false) } })).toEqual(['exam-rules']);
    expect(earned({ ...EMPTY, exams: { 'chess.c2.s1': rec(true) } })).toEqual(['exam-tactics']);
  });
});
