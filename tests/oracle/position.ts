// Позиции в нашем формате (src/draughts/types.ts) для стенда оракулов: построение, FEN, применение хода.
// Собственный код стенда — не зависит от реализации ядра.
import type { Color, Piece, Position, Variant } from '../../src/draughts/types';
import type { CanonMove } from './canon';
import { coordOf, promotionRank, squareCount, squareOfAlg } from './geometry';

export function makePosition(variant: Variant, turn: Color, entries: Iterable<readonly [number, Piece]>): Position {
  return { variant, turn, pieces: new Map(entries) };
}

function fenSide(pos: Position, color: Color): string {
  const squares = [...pos.pieces.entries()]
    .filter(([, p]) => p.color === color)
    .sort(([a], [b]) => a - b)
    .map(([sq, p]) => (p.king ? `K${sq}` : String(sq)));
  return `${color === 'white' ? 'W' : 'B'}${squares.join(',')}`;
}

/** PDN FEN в каноническом виде контракта: 'W:W31,32,K45:B1,2'. */
export function harnessFen(pos: Position): string {
  return `${pos.turn === 'white' ? 'W' : 'B'}:${fenSide(pos, 'white')}:${fenSide(pos, 'black')}`;
}

type SquareParser = (token: string) => number;

function parseLiteral(variant: Variant, text: string, parseSquare: SquareParser): Position {
  const [side, ...rest] = text.split(':');
  if (side !== 'W' && side !== 'B') throw new Error(`плохая строка позиции: ${text}`);
  const entries: [number, Piece][] = [];
  for (const part of rest) {
    const color: Color = part.startsWith('W') ? 'white' : 'black';
    for (const raw of part.slice(1).split(',').filter(Boolean)) {
      const king = raw.startsWith('K');
      entries.push([parseSquare(king ? raw.slice(1) : raw), { color, king }]);
    }
  }
  return makePosition(variant, side === 'W' ? 'white' : 'black', entries);
}

/** Числовой FEN как в отчёте: 'W:W28:B32,5', дамки с префиксом K. */
export function fromNumericFen(variant: Variant, fen: string): Position {
  return parseLiteral(variant, fen, Number);
}

/** Буквенная запись как в damka: 'B:Wc3,d4:BKa5' (сторона хода, белые, чёрные). */
export function fromAlgebraic(variant: Variant, text: string): Position {
  return parseLiteral(variant, text, (s) => squareOfAlg(variant, s));
}

/** Применение канонического хода средствами стенда (для perft оракулов). Входную позицию не меняет. */
export function applyCanon(pos: Position, m: CanonMove): Position {
  const piece = pos.pieces.get(m.from);
  if (!piece || piece.color !== pos.turn) throw new Error(`на поле ${m.from} нет фигуры стороны хода`);
  const taken = new Set(m.captured);
  const moved: Piece = { color: piece.color, king: piece.king || m.promotes };
  const rest = [...pos.pieces.entries()].filter(([sq]) => sq !== m.from && !taken.has(sq));
  return makePosition(pos.variant, pos.turn === 'white' ? 'black' : 'white', [...rest, [m.to, moved]]);
}

/**
 * Начальная позиция, ход белых. 10×10: чёрные 1–20, белые 31–50 (FMJD 2.8).
 * 8×8: белые a1…h2 по Минспорт 6.1.6 = поля 21–32, чёрные зеркально 1–12 (CONTRACT.md: нумерация).
 */
export function harnessStart(variant: Variant): Position {
  const rows = variant === 'russian' ? 3 : 4;
  const half = variant === 'russian' ? 4 : 5;
  const n = squareCount(variant);
  const entries: [number, Piece][] = [];
  for (let sq = 1; sq <= rows * half; sq++) entries.push([sq, { color: 'black', king: false }]);
  for (let sq = n - rows * half + 1; sq <= n; sq++) entries.push([sq, { color: 'white', king: false }]);
  return makePosition(variant, 'white', entries);
}

/** Простая на своём поле превращения — такую позицию генератор не строит. */
export function isManOnPromotionRank(variant: Variant, square: number, piece: Piece): boolean {
  return !piece.king && coordOf(variant, square).rank === promotionRank(variant, piece.color === 'white');
}
