import { describe, expect, it } from 'vitest';
import { activeDays, weekProgress, weekStart, WEEK_GOAL } from '../../../src/progress/activity';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();

describe('activeDays', () => {
  it('объединяет дни задач и уроков без повторов, по порядку', () => {
    const attempts = [{ day: '2026-12-10' }, { day: '2026-12-08' }, { day: '2026-12-10' }];
    const lessons = { 'chess.a': at(2026, 12, 9), 'chess.b': at(2026, 12, 10, 23) };
    expect(activeDays(attempts, lessons)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10']);
  });

  it('день только с уроком тоже учебный', () => {
    expect(activeDays([], { 'russian.a': at(2026, 12, 12, 0) })).toEqual(['2026-12-12']);
  });

  it('пусто → пусто', () => {
    expect(activeDays([], {})).toEqual([]);
  });
});

describe('weekStart', () => {
  it('неделя начинается с понедельника', () => {
    expect(weekStart('2026-12-12')).toBe('2026-12-07'); // суббота
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // понедельник
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // воскресенье
  });

  it('переходит через границу месяца и года', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
});

describe('weekProgress', () => {
  it('считает дни с понедельника по сегодня', () => {
    const days = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-09', '2026-12-12'];
    expect(weekProgress(days, '2026-12-12')).toEqual({ done: 3, goal: WEEK_GOAL, reached: false });
  });

  it('будущие дни не считаются', () => {
    expect(weekProgress(['2026-12-08', '2026-12-13'], '2026-12-12').done).toBe(1);
  });

  it('цель достигнута, когда дней не меньше цели', () => {
    const days = ['2026-12-07', '2026-12-08', '2026-12-09'];
    expect(weekProgress(days, '2026-12-09', 3)).toEqual({ done: 3, goal: 3, reached: true });
  });

  it('новая неделя начинается с нуля', () => {
    expect(weekProgress(['2026-12-12', '2026-12-13'], '2026-12-14').done).toBe(0);
  });
});
