import { describe, expect, it } from 'vitest';
import { streakDays } from '../../../src/progress/streak';
import { POINTS } from '../../../src/progress/points';

describe('streakDays', () => {
  it('пусто → 0', () => {
    expect(streakDays([], '2026-05-10')).toBe(0);
  });

  it('считает подряд, заканчивая сегодня', () => {
    expect(streakDays(['2026-05-08', '2026-05-09', '2026-05-10'], '2026-05-10')).toBe(3);
  });

  it('заканчивая вчера — серия ещё жива', () => {
    expect(streakDays(['2026-05-08', '2026-05-09'], '2026-05-10')).toBe(2);
  });

  it('последний день позавчера — серия прервана', () => {
    expect(streakDays(['2026-05-07', '2026-05-08'], '2026-05-10')).toBe(0);
  });

  it('пропуск обрывает серию; повторы и порядок не важны', () => {
    const days = ['2026-05-10', '2026-05-06', '2026-05-09', '2026-05-10', '2026-05-07', '2026-05-09'];
    expect(streakDays(days, '2026-05-10')).toBe(2);
  });

  it('переходит через границу месяца', () => {
    expect(streakDays(['2026-04-30', '2026-05-01'], '2026-05-01')).toBe(2);
  });

  it('дни из будущего не считаются', () => {
    expect(streakDays(['2026-05-11', '2026-05-10'], '2026-05-10')).toBe(1);
  });
});

describe('POINTS', () => {
  it('значения по контракту', () => {
    expect(POINTS).toEqual({ clean: 10, revancheCleared: 10, revancheOnTime: 2, lesson: 20, exam: 50 });
  });
});
