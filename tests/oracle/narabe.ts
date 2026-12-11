// Оракул narabe 1.5.0 (MIT, оба варианта). Порт адаптера из research/05 (tests/adapters.mjs, nbState/nbFull).
// Координаты narabe: Point {row, col}, row 0 — верхний ряд (сторона чёрных), col 0 — вертикаль «a».
// Значит, row = N − ряд, col = колонка; белые внизу и ходят вверх — как у нас.
import { createGame, isKingAt, movePiece, pieceMoves, pointOf } from '@johnmorrisdotca/narabe';
import type { Cell, GameState, Point } from '@johnmorrisdotca/narabe';
import type { Piece, Position, Variant } from '../../src/draughts/types';
import type { CanonMove } from './canon';
import { dedupe } from './canon';
import type { MoveEngine } from './engine';
import { BOARD_SIZE, coordOf, squareOf } from './geometry';
import { applyCanon, makePosition } from './position';

const NB_VARIANT = { russian: 'russianDraughts', international: 'internationalDraughts' } as const;

export function toPoint(variant: Variant, square: number): Point {
  const { col, rank } = coordOf(variant, square);
  return { row: BOARD_SIZE[variant] - rank, col };
}

export function fromPoint(variant: Variant, pt: Point): number {
  return squareOf(variant, { col: pt.col, rank: BOARD_SIZE[variant] - pt.row });
}

export function toNarabeState(pos: Position): GameState {
  const n = BOARD_SIZE[pos.variant];
  const base = createGame({ variant: NB_VARIANT[pos.variant], size: n });
  if (base.settings.size !== n) throw new Error(`narabe: размер доски ${base.settings.size}, ждали ${n}`);
  const board: Cell[] = new Array<Cell>(n * n).fill(null);
  const kings: Point[] = [];
  for (const [sq, piece] of pos.pieces) {
    const pt = toPoint(pos.variant, sq);
    board[pt.row * n + pt.col] = piece.color;
    if (piece.king) kings.push(pt);
  }
  return { ...base, board, kings, toPlay: pos.turn, moves: [], chainAt: null };
}

/** Ход narabe вместе с итоговым состоянием (для сверки позиции после хода). */
export interface NarabeMove extends CanonMove {
  readonly final: GameState;
}

interface Chain {
  readonly state: GameState;
  readonly start: Point;
  readonly captured: readonly number[];
}

function lastCaptured(variant: Variant, s: GameState): number[] {
  const last = s.moves[s.moves.length - 1];
  return (last?.captured ?? []).map((pt) => fromPoint(variant, pt));
}

function expand(variant: Variant, chain: Chain, wasKing: boolean, out: NarabeMove[]): void {
  const me = chain.state.toPlay;
  const from = chain.state.chainAt ?? chain.start;
  for (const to of pieceMoves(chain.state, from)) {
    const next = movePiece(chain.state, from, to);
    const captured = [...chain.captured, ...lastCaptured(variant, next)];
    if (next.chainAt && next.toPlay === me) {
      expand(variant, { state: next, start: chain.start, captured }, wasKing, out);
      continue;
    }
    const promotes = !wasKing && isKingAt(next.kings, to);
    out.push({ from: fromPoint(variant, chain.start), to: fromPoint(variant, to), captured, promotes, final: next });
  }
}

/** Все пути всех фигур стороны хода (без схлопывания). */
export function narabePaths(pos: Position): NarabeMove[] {
  const state = toNarabeState(pos);
  const n = BOARD_SIZE[pos.variant];
  const out: NarabeMove[] = [];
  state.board.forEach((cell, i) => {
    if (cell !== state.toPlay) return;
    const start = pointOf(n, i);
    const wasKing = isKingAt(state.kings, start);
    expand(pos.variant, { state, start, captured: [] }, wasKing, out);
  });
  return out;
}

/** Итоговое состояние narabe → наша позиция (ход передаётся сопернику). */
export function fromNarabeState(variant: Variant, s: GameState, turn: Position['turn']): Position {
  const n = BOARD_SIZE[variant];
  const entries: [number, Piece][] = [];
  s.board.forEach((cell, i) => {
    if (cell !== 'white' && cell !== 'black') return;
    const pt = pointOf(n, i);
    entries.push([fromPoint(variant, pt), { color: cell, king: isKingAt(s.kings, pt) }]);
  });
  return makePosition(variant, turn, entries);
}

export const narabe: MoveEngine<NarabeMove> = {
  name: '@johnmorrisdotca/narabe@1.5.0',
  variants: ['russian', 'international'],
  moves: (pos) => dedupe(narabePaths(pos)) as NarabeMove[],
  apply: applyCanon,
};
