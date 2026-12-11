import { describe, expect, it } from 'vitest';
import { formatMoveList } from '../../src/chess/move-list';

describe('formatMoveList', () => {
  it('нумерует ходы с белых', () => {
    expect(formatMoveList(['e4', 'e5', 'Кf3'], 'w', 1)).toBe('1. e4 e5 2. Кf3');
  });

  it('начинает с хода чёрных', () => {
    expect(formatMoveList(['Фxb2', 'Лd8#'], 'b', 12)).toBe('12… Фxb2 13. Лd8#');
  });

  it('пустой список — пустая строка', () => {
    expect(formatMoveList([], 'w', 1)).toBe('');
  });
});
