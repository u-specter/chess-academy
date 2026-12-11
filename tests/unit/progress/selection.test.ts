import { describe, expect, it } from 'vitest';
import { pickNew } from '../../../src/progress/selection';
import type { Puzzle } from '../../../src/puzzles/types';

function puzzle(id: string, rating: number, motif = 'fork'): Puzzle {
  return { id, game: 'chess', fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: ['a1a2', 'a2a3'], rating, motif, themes: [motif], source: { kind: 'lichess' } };
}

describe('pickNew', () => {
  const pool = [
    puzzle('a', 1200, 'fork'),
    puzzle('b', 1190, 'fork'),
    puzzle('c', 1300, 'pin'),
    puzzle('d', 900, 'pin'),
    puzzle('e', 1210, 'skewer'),
  ];

  it('берёт ближайшие к рейтингу − 300', () => {
    const got = pickNew(pool, 1500, new Set(), 1);
    expect(got.map((p) => p.id)).toEqual(['a']);
  });

  it('учитывает смещение', () => {
    expect(pickNew(pool, 1500, new Set(), 1, -600).map((p) => p.id)).toEqual(['d']);
    expect(pickNew(pool, 1300, new Set(), 1, 0).map((p) => p.id)).toEqual(['c']);
  });

  it('не повторяет задачи из seen', () => {
    const got = pickNew(pool, 1500, new Set(['a', 'b']), 2);
    expect(got.map((p) => p.id)).not.toContain('a');
    expect(got.map((p) => p.id)).not.toContain('b');
    expect(got).toHaveLength(2);
  });

  it('не ставит два одинаковых мотива подряд, когда можно', () => {
    const got = pickNew(pool, 1500, new Set(), 5);
    expect(got).toHaveLength(5);
    for (let i = 1; i < got.length; i += 1) {
      expect(got[i]?.motif).not.toBe(got[i - 1]?.motif);
    }
    expect(got.map((p) => p.id)).toEqual(['a', 'e', 'c', 'b', 'd']);
  });

  it('ради другого мотива берёт чуть более далёкую задачу', () => {
    const pool2 = [puzzle('f1', 1200, 'fork'), puzzle('f2', 1201, 'fork'), puzzle('p', 1250, 'pin')];
    expect(pickNew(pool2, 1500, new Set(), 2).map((p) => p.id)).toEqual(['f1', 'p']);
  });

  it('если других мотивов нет — повтор мотива допустим', () => {
    const only = [puzzle('x', 1200), puzzle('y', 1210), puzzle('z', 1220)];
    expect(pickNew(only, 1500, new Set(), 3).map((p) => p.id)).toEqual(['x', 'y', 'z']);
  });

  it('детерминирован: при равном расстоянии решает id, порядок пула не важен', () => {
    const tie = [puzzle('q', 1100, 'pin'), puzzle('p', 1300, 'pin')];
    expect(pickNew(tie, 1500, new Set(), 2).map((p) => p.id)).toEqual(['p', 'q']);
    expect(pickNew([...tie].reverse(), 1500, new Set(), 2).map((p) => p.id)).toEqual(['p', 'q']);
    expect(pickNew(pool, 1500, new Set(), 4)).toEqual(pickNew([...pool].reverse(), 1500, new Set(), 4));
  });

  it('count больше пула → всё, что есть; count 0 → пусто; пул не меняется', () => {
    const copy = [...pool];
    expect(pickNew(pool, 1500, new Set(), 50)).toHaveLength(5);
    expect(pickNew(pool, 1500, new Set(), 0)).toEqual([]);
    expect(pool).toEqual(copy);
  });
});
