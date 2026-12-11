import { describe, expect, it } from 'vitest';
import { isDarkSquare, squareAt, squareName, squaresTopDown } from '../../src/board/geometry';

describe('геометрия доски', () => {
  it('a1 тёмная, h1 светлая, a8 светлая (8×8)', () => {
    expect(isDarkSquare('a1')).toBe(true);
    expect(isDarkSquare('h1')).toBe(false);
    expect(isDarkSquare('a8')).toBe(false);
  });

  it('10×10: a1 тёмная, j10 тёмная', () => {
    expect(isDarkSquare('a1')).toBe(true);
    expect(isDarkSquare('j10')).toBe(true);
  });

  it('имена клеток', () => {
    expect(squareName(0, 1)).toBe('a1');
    expect(squareName(9, 10)).toBe('j10');
  });

  it('порядок клеток сверху вниз, белые внизу', () => {
    const sq = squaresTopDown(8, 'white');
    expect(sq[0]).toBe('a8');
    expect(sq[7]).toBe('h8');
    expect(sq[63]).toBe('h1');
  });

  it('порядок клеток при перевёрнутой доске', () => {
    const sq = squaresTopDown(8, 'black');
    expect(sq[0]).toBe('h1');
    expect(sq[63]).toBe('a8');
  });

  it('клетка под пальцем', () => {
    const rect = { left: 0, top: 0, width: 800, height: 800 };
    expect(squareAt(5, 5, rect, 8, 'white')).toBe('a8');
    expect(squareAt(795, 795, rect, 8, 'white')).toBe('h1');
    expect(squareAt(795, 795, rect, 8, 'black')).toBe('a8');
    expect(squareAt(-1, 5, rect, 8, 'white')).toBeNull();
    expect(squareAt(5, 801, rect, 8, 'white')).toBeNull();
  });
});
