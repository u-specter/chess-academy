// Детерминированный генератор случайных позиций — как в research/05 §3.3 (tests/fuzz.mjs):
// 3…14 попыток поставить фигуру на 8×8 и 3…22 на 10×10, цвета чередуются (первая — белая),
// дамка с вероятностью 25%, занятые поля и простые на своём поле превращения пропускаются,
// у каждой стороны ≥1 фигуры, очередь хода случайная. Итого 2…14 / 2…22 фигуры.
// ГПСЧ другой (mulberry32 вместо LCG), поэтому сами позиции не совпадают с прогоном исследования.
import type { Piece, Position, Variant } from '../../src/draughts/types';
import { squareCount } from './geometry';
import { isManOnPromotionRank, makePosition } from './position';

export type Rng = () => number;

/** mulberry32: число в [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KING_PROBABILITY = 0.25;
const MIN_ATTEMPTS = 3;
const EXTRA_ATTEMPTS: Readonly<Record<Variant, number>> = { russian: 12, international: 20 };

function tryPosition(variant: Variant, rnd: Rng): Position | null {
  const turn = rnd() < 0.5 ? 'white' : 'black';
  const total = MIN_ATTEMPTS + Math.floor(rnd() * EXTRA_ATTEMPTS[variant]);
  const n = squareCount(variant);
  const entries = new Map<number, Piece>();
  for (let i = 0; i < total; i++) {
    const square = 1 + Math.floor(rnd() * n);
    const piece: Piece = { color: i % 2 === 0 ? 'white' : 'black', king: rnd() < KING_PROBABILITY };
    if (entries.has(square) || isManOnPromotionRank(variant, square, piece)) continue;
    entries.set(square, piece);
  }
  const colors = new Set([...entries.values()].map((p) => p.color));
  return colors.size === 2 ? makePosition(variant, turn, entries) : null;
}

export function randomPosition(variant: Variant, rnd: Rng): Position {
  for (;;) {
    const pos = tryPosition(variant, rnd);
    if (pos) return pos;
  }
}

export function randomPositions(variant: Variant, seed: number, count: number): Position[] {
  const rnd = mulberry32(seed);
  return Array.from({ length: count }, () => randomPosition(variant, rnd));
}
