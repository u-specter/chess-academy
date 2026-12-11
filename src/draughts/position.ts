/**
 * Начальная позиция, применение хода, итог партии.
 * Начальная расстановка: Минспорт 6.1.6 (8×8: чёрные 1–12, белые 21–32); FMJD 2.8 (10×10: чёрные 1–20, белые 31–50).
 * Итог: Минспорт 6.1.7; FMJD Annex 1 7.2.2–7.2.3 — проигрывает сторона без фигур или без ходов.
 */
import { boardSize, opponent, squareCount } from './board';
import { legalSequences } from './movegen';
import type { Color, Move, Piece, Position, Variant } from './types';

const ROWS_PER_SIDE: Readonly<Record<Variant, number>> = { russian: 3, international: 4 };

export function startPosition(variant: Variant): Position {
  const total = squareCount(variant);
  const perSide = (ROWS_PER_SIDE[variant] * boardSize(variant)) / 2;
  const pieces = new Map<number, Piece>();
  for (let n = 1; n <= perSide; n += 1) pieces.set(n, { color: 'black', king: false });
  for (let n = total - perSide + 1; n <= total; n += 1) pieces.set(n, { color: 'white', king: false });
  return { variant, turn: 'white', pieces };
}

/** Новая позиция после хода; исходная не меняется. Сначала снимаются from и взятые, потом ставится to. */
export function applyMove(pos: Position, m: Move): Position {
  const piece = pos.pieces.get(m.from);
  if (!piece || piece.color !== pos.turn) {
    throw new Error(`applyMove: на поле ${m.from} нет фигуры стороны, чей ход`);
  }
  const pieces = new Map(pos.pieces);
  pieces.delete(m.from);
  for (const c of m.captured) pieces.delete(c);
  pieces.set(m.to, { color: piece.color, king: piece.king || m.promotes });
  return { variant: pos.variant, turn: opponent(pos.turn), pieces };
}

/** Победитель или null, если партия продолжается. */
export function gameResult(pos: Position): Color | null {
  const hasPieces = [...pos.pieces.values()].some((p) => p.color === pos.turn);
  if (!hasPieces || legalSequences(pos).length === 0) return opponent(pos.turn);
  return null;
}
