import { describe, expect, it } from 'vitest';
import { LAB_MODES } from '../../src/views/lab/board-lab';
import { applyMove, legalMoves, moveToText, parseFen } from '../../src/draughts/index';
import { ChessPosition } from '../../src/chess/position';

describe('позиции служебного экрана «Доска»', () => {
  it.each(LAB_MODES.filter((m) => m.game !== 'chess' && m.answer))('$id: решение играется, официальная запись совпадает с текстом', (mode) => {
    const variant = mode.game as 'russian' | 'international';
    let pos = parseFen(variant, mode.fen);
    const official: string[] = [];
    for (const text of mode.answer!) {
      const move = legalMoves(pos).find((m) => moveToText(variant, m, 'algebraic') === text);
      expect(move, `ход ${text} легален`).toBeDefined();
      official.push(moveToText(variant, move!, 'official', legalMoves(pos)));
      pos = applyMove(pos, move!);
    }
    // Каждый официальный ход упомянут в тексте решения
    for (const t of official) expect(mode.solution).toContain(t);
  });

  it('позиции партий — стандартная расстановка', () => {
    expect(legalMoves(parseFen('russian', 'W:W21-32:B1-12'))).toHaveLength(7);
    expect(legalMoves(parseFen('international', 'W:W31-50:B1-20'))).toHaveLength(9);
  });

  it('шахматные FEN валидны', () => {
    for (const m of LAB_MODES.filter((x) => x.game === 'chess')) expect(() => ChessPosition.fromFen(m.fen)).not.toThrow();
  });
});
