/// <reference types="node" />
import { afterAll, describe, expect, it, vi } from 'vitest';
import { newFsrsCard, reviewFsrs } from '../../../src/progress/fsrs';
import { isDue, openCard } from '../../../src/progress/revanche';
import type { Puzzle } from '../../../src/puzzles/types';

// Ташкент, UTC+5: граница суток UTC приходится на 05:00 по местному времени.
const previousTz = vi.hoisted(() => {
  const before = process.env.TZ;
  process.env.TZ = 'Asia/Tashkent';
  return before;
});

afterAll(() => {
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});

function withTz<T>(tz: string, fn: () => T): T {
  const before = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    process.env.TZ = before;
  }
}

const puzzle: Puzzle = { id: 'p', game: 'chess', fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: ['a1a2', 'a2a3'], rating: 1200, motif: 'fork', themes: ['fork'], source: { kind: 'lichess' } };

describe('FSRS считает дни по местному времени (Asia/Tashkent)', () => {
  it('часовой пояс действительно UTC+5', () => {
    expect(new Date(2026, 4, 1, 12).getTimezoneOffset()).toBe(-300);
  });

  it('повторы в 03:00 в соседние местные дни → elapsed_days = 1', () => {
    const t1 = new Date(2026, 4, 1, 3);
    const t2 = new Date(2026, 4, 2, 3);
    const c1 = reviewFsrs(newFsrsCard(t1), 'clean', t1);
    expect(reviewFsrs(c1, 'clean', t2).elapsed_days).toBe(1);
  });

  it('06:00 и 03:00 следующего местного дня (тот же день по UTC) → elapsed_days = 1', () => {
    const t1 = new Date(2026, 4, 1, 6);
    const t2 = new Date(2026, 4, 2, 3);
    const c1 = reviewFsrs(newFsrsCard(t1), 'clean', t1);
    const c2 = reviewFsrs(c1, 'clean', t2);
    expect(c2.elapsed_days).toBe(1);
  });

  it('хранятся настоящие моменты времени: last_review = момент повтора, due — полдень', () => {
    const t = new Date(2026, 4, 1, 3, 17);
    const c = reviewFsrs(newFsrsCard(t), 'failed', t);
    expect(c.last_review).toBe(t.getTime());
    expect(c.due).toBe(new Date(2026, 4, 2, 12).getTime());
    const c2 = reviewFsrs(c, 'clean', new Date(2026, 4, 2, 4));
    expect(c2.last_review).toBe(new Date(2026, 4, 2, 4).getTime());
  });

  it('переезд на 5 часов западнее не делает реванш «сегодняшним»', () => {
    const failedAt = new Date(2026, 4, 1, 22);
    const card = openCard(puzzle, failedAt);
    const sameEvening = failedAt.getTime() + 30 * 60_000;
    withTz('UTC', () => {
      expect(isDue(card, new Date(sameEvening))).toBe(false);
      expect(isDue(card, new Date(2026, 4, 1, 23, 59))).toBe(false);
      expect(isDue(card, new Date(2026, 4, 2, 0, 5))).toBe(true);
    });
  });
});
