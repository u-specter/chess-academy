// Геометрия доски для оракулов. Написана отдельно от ядра (src/draughts), чтобы не проверять
// ядро его же функциями. Нумерация — CONTRACT.md / FMJD 2.6: тёмные поля 1…N²/2 построчно слева
// направо, начиная с верхнего ряда (сторона чёрных); a1 — тёмное поле.
import type { Variant } from '../../src/draughts/types';

export const BOARD_SIZE: Readonly<Record<Variant, number>> = { russian: 8, international: 10 };

/** Колонка 0…N−1 (a = 0) и ряд 1…N (ряд 1 — сторона белых). */
export interface Coord {
  readonly col: number;
  readonly rank: number;
}

export function squareCount(variant: Variant): number {
  const n = BOARD_SIZE[variant];
  return (n * n) / 2;
}

export function isDark(col: number, rank: number): boolean {
  return (col + rank) % 2 === 1;
}

export function coordOf(variant: Variant, square: number): Coord {
  if (!Number.isInteger(square) || square < 1 || square > squareCount(variant)) {
    throw new RangeError(`нет поля ${square} в варианте ${variant}`);
  }
  const n = BOARD_SIZE[variant];
  const half = n / 2;
  const rank = n - Math.floor((square - 1) / half);
  const k = (square - 1) % half;
  // В чётном ряду тёмные поля на b, d, f…; в нечётном — на a, c, e…
  const col = 2 * k + (rank % 2 === 0 ? 1 : 0);
  return { col, rank };
}

export function squareOf(variant: Variant, coord: Coord): number {
  const n = BOARD_SIZE[variant];
  const { col, rank } = coord;
  if (col < 0 || col >= n || rank < 1 || rank > n || !isDark(col, rank)) {
    throw new RangeError(`поле col=${col} rank=${rank} не тёмное или вне доски ${variant}`);
  }
  return (n - rank) * (n / 2) + Math.floor(col / 2) + 1;
}

export function algOf(variant: Variant, square: number): string {
  const { col, rank } = coordOf(variant, square);
  return `${String.fromCharCode(97 + col)}${rank}`;
}

export function squareOfAlg(variant: Variant, name: string): number {
  const match = /^([a-j])(\d{1,2})$/.exec(name);
  if (!match) throw new RangeError(`не поле: ${name}`);
  const col = match[1]!.charCodeAt(0) - 97;
  return squareOf(variant, { col, rank: Number(match[2]) });
}

/** Ряд превращения для цвета: белые идут вверх (ряд N), чёрные вниз (ряд 1). */
export function promotionRank(variant: Variant, white: boolean): number {
  return white ? BOARD_SIZE[variant] : 1;
}
