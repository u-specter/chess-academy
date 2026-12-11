import { describe, expect, it } from 'vitest';
import { dueCards, isDue, openCard, pickRevanchePuzzle, recordRevanche } from '../../../src/progress/revanche';
import type { ReviewCard } from '../../../src/progress/types';
import type { DraughtsPuzzle, Puzzle } from '../../../src/puzzles/types';

const at = (d: number, h: number, m = 0) => new Date(2026, 4, d, h, m);

function puzzle(id: string, rating: number, motif = 'fork', game: DraughtsPuzzle['game'] = 'russian'): Puzzle {
  return { id, game, fen: 'W:W1:B2', solution: ['a1-b2'], rating, motif, task: 'т', hint: 'п', source: { kind: 'generated' } };
}

const origin = puzzle('o', 1200);

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(deepFreeze);
    Object.freeze(o);
  }
  return o;
}

describe('openCard', () => {
  it('заводит активную карточку по задаче, FSRS получил Again', () => {
    const t = at(1, 21);
    const c = openCard(origin, t);
    expect(c.id).toBe('russian:o');
    expect(c.game).toBe('russian');
    expect(c.motif).toBe('fork');
    expect(c.originPuzzleId).toBe('o');
    expect(c.ratingAnchor).toBe(1200);
    expect(c.status).toBe('active');
    expect(c.successDays).toEqual([]);
    expect(c.history).toEqual([]);
    expect(c.createdDay).toBe('2026-05-01');
    expect(c.fsrs.reps).toBe(1);
    expect(c.fsrs.last_review).toBe(t.getTime());
  });
});

describe('isDue — по дням, не по времени', () => {
  it('ошибка в 23:00 → в 00:05 следующего дня уже пора, в 23:59 того же дня — нет', () => {
    const c = openCard(origin, at(1, 23));
    expect(isDue(c, at(1, 23, 59))).toBe(false);
    expect(isDue(c, at(2, 0, 5))).toBe(true);
  });

  it('ошибка в 21:00 → утром в 09:00 следующего дня пора', () => {
    const c = openCard(origin, at(1, 21));
    expect(isDue(c, at(2, 9))).toBe(true);
  });

  it('отыгранная карточка не просрочена', () => {
    const c: ReviewCard = { ...openCard(origin, at(1, 21)), status: 'cleared' };
    expect(isDue(c, at(10, 9))).toBe(false);
  });
});

describe('recordRevanche', () => {
  it('два успеха в разные дни подряд → cleared', () => {
    const c0 = openCard(origin, at(1, 21));
    const c1 = recordRevanche(c0, 'o', 'clean', at(2, 9));
    expect(c1.successDays).toEqual(['2026-05-02']);
    expect(c1.status).toBe('active');
    const c2 = recordRevanche(c1, 's', 'hinted', at(5, 9));
    expect(c2.successDays).toEqual(['2026-05-02', '2026-05-05']);
    expect(c2.status).toBe('cleared');
  });

  it('второй успех в тот же день не засчитывается', () => {
    const c1 = recordRevanche(openCard(origin, at(1, 21)), 'o', 'clean', at(2, 9));
    const c2 = recordRevanche(c1, 's', 'clean', at(2, 22));
    expect(c2.successDays).toEqual(['2026-05-02']);
    expect(c2.status).toBe('active');
    expect(c2.history).toHaveLength(2);
  });

  it('ошибка сбрасывает successDays и даёт Again', () => {
    const c1 = recordRevanche(openCard(origin, at(1, 21)), 'o', 'clean', at(2, 9));
    const t = at(5, 9);
    const c2 = recordRevanche(c1, 's', 'failed', t);
    expect(c2.successDays).toEqual([]);
    expect(c2.status).toBe('active');
    expect(isDue(c2, at(5, 23, 59))).toBe(false);
    expect(isDue(c2, at(6, 0, 1))).toBe(true);
    const c3 = recordRevanche(c2, 's2', 'clean', at(6, 9));
    expect(c3.successDays).toEqual(['2026-05-06']);
    expect(c3.status).toBe('active');
  });

  it('history растёт всегда, вход не изменяется', () => {
    const c0 = deepFreeze(openCard(origin, at(1, 21)));
    const c1 = recordRevanche(c0, 'o', 'failed', at(2, 9));
    const c2 = recordRevanche(c1, 's', 'clean', at(3, 9));
    expect(c0.history).toEqual([]);
    expect(c2.history).toEqual([
      { day: '2026-05-02', puzzleId: 'o', outcome: 'failed' },
      { day: '2026-05-03', puzzleId: 's', outcome: 'clean' },
    ]);
    expect(c2.fsrs.reps).toBe(3);
  });
});

describe('dueCards', () => {
  it('только просроченные, самые старые первыми, не больше limit', () => {
    const cards = [3, 1, 2, 4].map((d) => ({ ...openCard(puzzle(`p${d}`, 1000), at(d, 12)) }));
    const due = dueCards(cards, at(3, 10));
    expect(due.map((c) => c.originPuzzleId)).toEqual(['p1', 'p2']);
    expect(dueCards(cards, at(20, 10), 3).map((c) => c.originPuzzleId)).toEqual(['p1', 'p2', 'p3']);
    expect(dueCards(cards, at(20, 10))).toHaveLength(4);
  });

  it('по умолчанию не больше 10', () => {
    const cards = Array.from({ length: 15 }, (_, i) => openCard(puzzle(`p${i}`, 1000), at(1, i)));
    expect(dueCards(cards, at(9, 9))).toHaveLength(10);
  });
});

describe('pickRevanchePuzzle', () => {
  const pool: readonly Puzzle[] = [
    origin,
    puzzle('far', 1500),
    puzzle('near', 1250),
    puzzle('nearer', 1180),
    puzzle('other-motif', 1200, 'pin'),
    puzzle('other-game', 1200, 'fork', 'international'),
  ];

  it('первый возврат — исходная задача', () => {
    const c = openCard(origin, at(1, 21));
    expect(pickRevanchePuzzle(c, pool, new Set())?.id).toBe('o');
  });

  it('дальше — ближайшая по рейтингу сестра той же игры и мотива, не из seen', () => {
    const c = recordRevanche(openCard(origin, at(1, 21)), 'o', 'clean', at(2, 9));
    expect(pickRevanchePuzzle(c, pool, new Set(['o']))?.id).toBe('nearer');
    expect(pickRevanchePuzzle(c, pool, new Set(['o', 'nearer']))?.id).toBe('near');
  });

  it('если сестёр в ±200 нет — исходная задача', () => {
    const c = recordRevanche(openCard(origin, at(1, 21)), 'o', 'clean', at(2, 9));
    expect(pickRevanchePuzzle(c, pool, new Set(['o', 'nearer', 'near']))?.id).toBe('o');
  });

  it('если исходной задачи нет в пуле и сестёр нет — null', () => {
    const c = openCard(origin, at(1, 21));
    expect(pickRevanchePuzzle(c, [puzzle('x', 2000)], new Set())).toBeNull();
  });
});
