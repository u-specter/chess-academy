/// <reference types="node" />
import { afterAll, describe, expect, it, vi } from 'vitest';
import { dayKey } from '../../../src/progress/clock';
import { newFsrsCard, reviewFsrs } from '../../../src/progress/fsrs';
import { isDue, openCard } from '../../../src/progress/revanche';
import type { Puzzle } from '../../../src/puzzles/types';

// Часовой пояс с переходом на летнее время; vi.hoisted ставит его до импортов и первого Date.
const previousTz = vi.hoisted(() => {
  const before = process.env.TZ;
  process.env.TZ = 'Europe/Berlin';
  return before;
});

afterAll(() => {
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});

const puzzle: Puzzle = { id: 'p', game: 'russian', fen: 'W:W1:B2', solution: ['a1-b2'], rating: 1200, motif: 'udar', task: 'т', hint: 'п', source: { kind: 'generated' } };

describe('FSRS и переход на летнее/зимнее время (Europe/Berlin)', () => {
  it('часовой пояс действительно с переходом', () => {
    expect(new Date(2026, 2, 28, 12).getTimezoneOffset()).toBe(-60);
    expect(new Date(2026, 2, 30, 12).getTimezoneOffset()).toBe(-120);
  });

  it('весна (ночь на 29 марта короче): Again в 23:30 → ровно завтра, не послезавтра', () => {
    const t = new Date(2026, 2, 28, 23, 30);
    const c = reviewFsrs(newFsrsCard(t), 'failed', t);
    expect(c.due).toBe(new Date(2026, 2, 29, 12).getTime());
    expect(dayKey(new Date(c.due))).toBe('2026-03-29');
  });

  it('осень (ночь на 25 октября длиннее): Again в 00:30 → завтра, а не тот же день', () => {
    const t = new Date(2026, 9, 25, 0, 30);
    const c = reviewFsrs(newFsrsCard(t), 'failed', t);
    expect(c.due).toBe(new Date(2026, 9, 26, 12).getTime());
  });

  it('Good на новой карточке через переход — целые календарные дни, полдень', () => {
    const t = new Date(2026, 2, 27, 22, 0);
    const c = reviewFsrs(newFsrsCard(t), 'clean', t);
    expect(dayKey(new Date(c.due))).toBe('2026-03-30');
    expect(new Date(c.due).getHours()).toBe(12);
  });

  it('реванш после ошибки накануне перехода возвращается утром следующего дня', () => {
    const c = openCard(puzzle, new Date(2026, 2, 28, 23, 30));
    expect(isDue(c, new Date(2026, 2, 28, 23, 59))).toBe(false);
    expect(isDue(c, new Date(2026, 2, 29, 9))).toBe(true);
  });
});
