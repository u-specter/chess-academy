import { describe, expect, it } from 'vitest';
import { ChessPosition } from '../../src/chess/position';

// Позиция задачи из design/screens/Puzzle.dc.html: мат в один ход Лd8#
const BACK_RANK = '6k1/5ppp/8/8/8/8/1q3PPP/3R2K1 w - - 0 1';

describe('ChessPosition', () => {
  it('раскладывает фигуры по клеткам', () => {
    const pos = ChessPosition.fromFen(BACK_RANK);
    expect(pos.pieces()).toMatchObject({ g1: 'wK', d1: 'wR', g8: 'bK', b2: 'bQ', h7: 'bP' });
    expect(pos.turn()).toBe('w');
  });

  it('ладья d1 может пойти на d8', () => {
    const pos = ChessPosition.fromFen(BACK_RANK);
    expect(pos.targets('d1')).toContain('d8');
    expect(pos.targets('g8')).toEqual([]); // не очередь чёрных
  });

  it('Лd8 — мат, запись по-русски', () => {
    const pos = ChessPosition.fromFen(BACK_RANK);
    const res = pos.play('d1', 'd8');
    expect(res).not.toBeNull();
    expect(res!.san).toBe('Rd8#');
    expect(res!.ru).toBe('Лd8#');
    expect(res!.position.isCheckmate()).toBe(true);
    // исходная позиция не меняется
    expect(pos.pieces().d1).toBe('wR');
  });

  it('нелегальный ход отклоняется', () => {
    const pos = ChessPosition.fromFen(BACK_RANK);
    expect(pos.play('d1', 'e2')).toBeNull();
    expect(pos.play('g1', 'g2')).toBeNull();
    expect(pos.play('a3', 'a4')).toBeNull();
  });

  it('распознаёт превращение и требует фигуру', () => {
    const pos = ChessPosition.fromFen('8/4P3/8/8/8/8/8/k6K w - - 0 1');
    expect(pos.isPromotion('e7', 'e8')).toBe(true);
    expect(pos.isPromotion('h1', 'h2')).toBe(false);
    const res = pos.play('e7', 'e8', 'n');
    expect(res!.ru).toBe('e8К');
    expect(res!.position.pieces().e8).toBe('wN');
  });

  it('позиция — неизменяемая: play возвращает новую', () => {
    const pos = ChessPosition.start();
    const res = pos.play('e2', 'e4');
    expect(res!.position.turn()).toBe('b');
    expect(pos.turn()).toBe('w');
  });

  it('битая FEN даёт понятную ошибку', () => {
    expect(() => ChessPosition.fromFen('мусор')).toThrow(/FEN/);
  });
});
