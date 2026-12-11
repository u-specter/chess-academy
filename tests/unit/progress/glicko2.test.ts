import { describe, expect, it } from 'vitest';
import { DEFAULT_RATING, updateRating } from '../../../src/progress/glicko2';

describe('Glicko-2', () => {
  it('старт 1500 / 350 / 0.06', () => {
    expect(DEFAULT_RATING).toEqual({ rating: 1500, rd: 350, vol: 0.06 });
  });

  it('пример Glickman: 1500/200 против 1400/30 W, 1550/100 L, 1700/300 L', () => {
    const player = { rating: 1500, rd: 200, vol: 0.06 };
    const result = updateRating(player, [
      { rating: 1400, rd: 30, score: 1 },
      { rating: 1550, rd: 100, score: 0 },
      { rating: 1700, rd: 300, score: 0 },
    ]);
    expect(result.rating).toBeCloseTo(1464.06, 1);
    expect(result.rd).toBeCloseTo(151.52, 1);
    expect(result.vol).toBeCloseTo(0.05999, 4);
    expect(player).toEqual({ rating: 1500, rd: 200, vol: 0.06 });
  });

  it('без партий растёт только RD (шаг 6)', () => {
    const player = { rating: 1500, rd: 200, vol: 0.06 };
    const result = updateRating(player, []);
    const phi = 200 / 173.7178;
    const expectedRd = Math.sqrt(phi * phi + 0.06 * 0.06) * 173.7178;
    expect(result.rating).toBe(1500);
    expect(result.vol).toBe(0.06);
    expect(result.rd).toBeCloseTo(expectedRd, 6);
    expect(result.rd).toBeGreaterThan(200);
  });

  it('без партий RD не превышает 350', () => {
    expect(updateRating(DEFAULT_RATING, []).rd).toBe(350);
    expect(updateRating({ rating: 1500, rd: 349.9, vol: 0.06 }, []).rd).toBeLessThanOrEqual(350);
  });

  it('результат всегда в допустимых границах: rd (0, 350], vol [1e-4, 1]', () => {
    const extremes = [
      { rating: 1500, rd: 30, vol: 1e-4 },
      { rating: 1500, rd: 350, vol: 1 },
      { rating: 3000, rd: 1, vol: 1e-4 },
    ];
    for (const player of extremes) {
      for (const score of [0, 0.5, 1] as const) {
        for (let i = 0, r = player; i < 30; i += 1) {
          r = updateRating(r, [{ rating: 800, rd: 30, score }]);
          expect(Number.isFinite(r.rating)).toBe(true);
          expect(r.rd).toBeGreaterThan(0);
          expect(r.rd).toBeLessThanOrEqual(350);
          expect(r.vol).toBeGreaterThanOrEqual(1e-4);
          expect(r.vol).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('победа над сильным соперником поднимает рейтинг, поражение от слабого — опускает', () => {
    const up = updateRating(DEFAULT_RATING, [{ rating: 1700, rd: 80, score: 1 }]);
    const down = updateRating(DEFAULT_RATING, [{ rating: 1300, rd: 80, score: 0 }]);
    expect(up.rating).toBeGreaterThan(1500);
    expect(down.rating).toBeLessThan(1500);
    expect(up.rd).toBeLessThan(350);
  });

  it('ничья с равным почти не меняет рейтинг', () => {
    const r = updateRating({ rating: 1500, rd: 100, vol: 0.06 }, [{ rating: 1500, rd: 100, score: 0.5 }]);
    expect(r.rating).toBeCloseTo(1500, 6);
  });
});
