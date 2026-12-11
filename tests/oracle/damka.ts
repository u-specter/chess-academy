// Оракул damka (antonmedv, MIT, git ed824bf, только русские 8×8): завендоренный src/engine/movegen.ts.
// Вход damka — буквенная строка 'W:Wa1,Kc3:Bf6' (position.ts parsePos), выход — поля 0…63:
// a1 = 0, b1 = 1, …, h8 = 63 (vendor/damka/src/game/types.ts, тип Square), т.е. индекс = (ряд−1)·8 + колонка.
import type { Color, Position } from '../../src/draughts/types';
import type { CanonMove } from './canon';
import { dedupe } from './canon';
import type { MoveEngine } from './engine';
import { algOf, squareOf } from './geometry';
import { applyCanon } from './position';
import { generateDetailed } from './vendor/damka/src/engine/movegen';
import { parsePos } from './vendor/damka/src/engine/position';

const BOARD = 8;

export function fromSquare64(index: number): number {
  return squareOf('russian', { col: index % BOARD, rank: Math.floor(index / BOARD) + 1 });
}

function side(pos: Position, color: Color): string {
  return [...pos.pieces.entries()]
    .filter(([, p]) => p.color === color)
    .map(([sq, p]) => `${p.king ? 'K' : ''}${algOf('russian', sq)}`)
    .join(',');
}

/** Наша позиция → строка позиции damka. */
export function toDamkaLiteral(pos: Position): string {
  return `${pos.turn === 'white' ? 'W' : 'B'}:W${side(pos, 'white')}:B${side(pos, 'black')}`;
}

/** Все пути damka, без схлопывания. promotes — поле damka (простая закончила ход дамкой). */
export function damkaPaths(pos: Position): CanonMove[] {
  if (pos.variant !== 'russian') throw new Error('damka — только русские шашки');
  return generateDetailed(parsePos(toDamkaLiteral(pos))).map((m) => ({
    from: fromSquare64(m.from),
    to: fromSquare64(m.to),
    captured: m.captures.map(fromSquare64),
    promotes: m.promotes,
  }));
}

export const damka: MoveEngine = {
  name: 'damka (antonmedv, git ed824bf, vendored movegen.ts)',
  variants: ['russian'],
  moves: (pos) => dedupe(damkaPaths(pos)),
  apply: applyCanon,
};
