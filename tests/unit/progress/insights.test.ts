import { describe, expect, it } from 'vitest';
import { firstTry, longestStreak, performance, weakSpots, weekDays, WEAK_MIN_MISTAKES } from '../../../src/progress/insights';
import type { Attempt, Outcome } from '../../../src/progress/types';
import type { ChessPuzzle, GameId, Puzzle } from '../../../src/puzzles/types';

let seq = 0;
function attempt(puzzleId: string, outcome: Outcome, over: Partial<Attempt> = {}): Attempt {
  seq += 1;
  return { game: 'chess', puzzleId, context: 'daily', day: '2026-12-10', at: seq, durationMs: 1000, outcome, hintLevel: 0, rated: true, ...over };
}

function puzzle(id: string, motif: string, rating = 1500, game: GameId = 'chess'): Puzzle {
  const p: ChessPuzzle = { id, game: 'chess', fen: '', moves: [], rating, motif, themes: [], source: { kind: 'lichess' } };
  return game === 'chess' ? p : ({ ...p, game, solution: [], task: '', hint: '' } as unknown as Puzzle);
}

describe('firstTry', () => {
  it('считает только первые попытки (rated): реванш и повторы не входят', () => {
    const attempts = [
      attempt('a', 'clean'),
      attempt('b', 'failed'),
      attempt('c', 'hinted'),
      attempt('b2', 'clean', { context: 'revanche', rated: false }),
    ];
    expect(firstTry(attempts)).toEqual({ clean: 1, total: 3 });
  });

  it('пусто → 0 из 0', () => {
    expect(firstTry([])).toEqual({ clean: 0, total: 0 });
  });
});

describe('weekDays', () => {
  it('семь дней с понедельника: сделано, пропущено, сегодня, впереди', () => {
    const days = weekDays(['2026-12-07', '2026-12-09'], '2026-12-10'); // четверг
    expect(days.map((d) => d.short)).toEqual(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']);
    expect(days.map((d) => d.state)).toEqual(['done', 'missed', 'done', 'today', 'upcoming', 'upcoming', 'upcoming']);
    expect(days[0]?.long).toBe('понедельник');
  });

  it('сегодня с занятием — «done»', () => {
    expect(weekDays(['2026-12-13'], '2026-12-13').at(-1)?.state).toBe('done');
  });
});

describe('longestStreak', () => {
  it('лучшая серия за всё время, а не текущая', () => {
    expect(longestStreak(['2026-11-01', '2026-11-02', '2026-11-03', '2026-12-10'])).toBe(3);
  });

  it('через границу месяца и без повторов', () => {
    expect(longestStreak(['2026-12-01', '2026-11-30', '2026-11-30'])).toBe(2);
  });

  it('пусто → 0', () => {
    expect(longestStreak([])).toBe(0);
  });
});

describe('performance', () => {
  it('формула Lichess: средний рейтинг − 500 + 1000 × доля с первого раза', () => {
    const items = [
      { attempt: attempt('a', 'clean'), puzzle: puzzle('a', 'fork', 1400) },
      { attempt: attempt('b', 'failed'), puzzle: puzzle('b', 'fork', 1600) },
    ];
    expect(performance(items)).toBe(1500 - 500 + 500);
  });

  it('подсказка — не «с первого раза»', () => {
    expect(performance([{ attempt: attempt('a', 'hinted'), puzzle: puzzle('a', 'fork', 1500) }])).toBe(1000);
  });
});

describe('weakSpots', () => {
  const pack = [
    ...['f1', 'f2', 'f3', 'f4', 'f5'].map((id) => puzzle(id, 'fork')),
    ...['p1', 'p2', 'p3', 'p4'].map((id) => puzzle(id, 'pin')),
    puzzle('pinNew', 'pin'),
    puzzle('pinNew2', 'pin'),
  ];

  it(`тема слабая: ошибок не меньше ${WEAK_MIN_MISTAKES} и результат ниже общего`, () => {
    const attempts = [
      ...['f1', 'f2', 'f3', 'f4', 'f5'].map((id) => attempt(id, 'clean')),
      attempt('p1', 'failed'),
      attempt('p2', 'failed'),
      attempt('p3', 'failed'),
      attempt('p4', 'clean'),
    ];
    const weak = weakSpots('chess', attempts, pack);
    expect(weak).toHaveLength(1);
    expect(weak[0]).toMatchObject({ game: 'chess', motif: 'pin', tasks: 4, mistakes: 3, fresh: 2 });
    expect(weak[0]!.performance).toBeLessThan(weak[0]!.overall);
  });

  it('две ошибки — ещё не слабое место', () => {
    const attempts = [attempt('f1', 'clean'), attempt('f2', 'clean'), attempt('p1', 'failed'), attempt('p2', 'failed'), attempt('p3', 'clean')];
    expect(weakSpots('chess', attempts, pack)).toEqual([]);
  });

  it('если все ошибки в одной теме и других тем нет — результат равен общему, тема не слабая', () => {
    const attempts = ['p1', 'p2', 'p3'].map((id) => attempt(id, 'failed'));
    expect(weakSpots('chess', attempts, pack)).toEqual([]);
  });

  it('ошибки реванша не считаются: только первые попытки', () => {
    const attempts = [
      ...['f1', 'f2', 'f3'].map((id) => attempt(id, 'clean')),
      attempt('p1', 'failed'),
      attempt('p2', 'failed', { context: 'revanche', rated: false }),
      attempt('p3', 'failed', { context: 'revanche', rated: false }),
    ];
    expect(weakSpots('chess', attempts, pack)).toEqual([]);
  });

  it('задачи, которых нет в пакете, пропускаются; «fresh» не считает виденные в реванше', () => {
    const attempts = [
      ...['f1', 'f2', 'f3'].map((id) => attempt(id, 'clean')),
      ...['p1', 'p2', 'p3'].map((id) => attempt(id, 'failed')),
      attempt('gone', 'failed'),
      attempt('pinNew', 'clean', { context: 'revanche', rated: false }),
    ];
    const [weak] = weakSpots('chess', attempts, pack);
    expect(weak).toMatchObject({ motif: 'pin', tasks: 3, mistakes: 3, fresh: 2 /* p4 и pinNew2 */ });
  });

  it('другие игры не смешиваются', () => {
    const attempts = ['p1', 'p2', 'p3'].map((id) => attempt(id, 'failed', { game: 'russian' }));
    expect(weakSpots('chess', attempts, pack)).toEqual([]);
  });

  it('сначала худший результат', () => {
    const big = [
      ...pack,
      ...['s1', 's2', 's3'].map((id) => puzzle(id, 'skewer', 1000)),
      ...['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((id) => puzzle(id, 'mateIn1', 1500)),
    ];
    const attempts = [
      ...['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((id) => attempt(id, 'clean')),
      ...['p1', 'p2', 'p3'].map((id) => attempt(id, 'failed')),
      ...['s1', 's2', 's3'].map((id) => attempt(id, 'failed')),
    ];
    expect(weakSpots('chess', attempts, big).map((w) => w.motif)).toEqual(['skewer', 'pin']);
  });
});
