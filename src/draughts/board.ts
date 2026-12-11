/**
 * Геометрия доски: нумерация тёмных полей и диагональные лучи.
 * Нумерация (CONTRACT.md, FMJD 2.6): тёмные поля 1…N²/2 построчно слева направо, начиная с верхнего ряда;
 * a1 — тёмное поле. num = (N − ряд)·N/2 + ⌊колонка/2⌋ + 1.
 */
import type { Color, Variant } from './types';

/** Колонка 0…N−1 (a = 0), ряд 1…N (белые внизу). */
export interface Coord {
  readonly col: number;
  readonly row: number;
}

/** Направление по диагонали: dRow = +1 — вверх (вперёд для белых). */
export interface Dir {
  readonly dCol: number;
  readonly dRow: number;
}

export const DIRS: readonly Dir[] = [
  { dCol: 1, dRow: 1 },
  { dCol: -1, dRow: 1 },
  { dCol: 1, dRow: -1 },
  { dCol: -1, dRow: -1 },
];

export interface Geometry {
  readonly size: number;
  readonly squares: number;
  /** rays[n][d] — поля от n (не включая) до края доски в направлении DIRS[d]. */
  readonly rays: readonly (readonly (readonly number[])[])[];
}

export function boardSize(variant: Variant): number {
  return variant === 'russian' ? 8 : 10;
}

export function squareCount(variant: Variant): number {
  const n = boardSize(variant);
  return (n * n) / 2;
}

export function isSquare(variant: Variant, n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= squareCount(variant);
}

export function isDark(c: Coord): boolean {
  return (c.col + c.row) % 2 === 1;
}

export function onBoard(size: number, c: Coord): boolean {
  return c.col >= 0 && c.col < size && c.row >= 1 && c.row <= size;
}

/** Номер тёмного поля по координатам (без проверок). */
export function coordToNum(size: number, c: Coord): number {
  return (size - c.row) * (size / 2) + Math.floor(c.col / 2) + 1;
}

/** Координаты поля по номеру (без проверок). */
export function numToCoord(size: number, n: number): Coord {
  const half = size / 2;
  const row = size - Math.floor((n - 1) / half);
  const k = (n - 1) % half;
  return { col: 2 * k + (row % 2 === 0 ? 1 : 0), row };
}

function buildRay(size: number, from: Coord, d: Dir): number[] {
  const out: number[] = [];
  let c: Coord = { col: from.col + d.dCol, row: from.row + d.dRow };
  while (onBoard(size, c)) {
    out.push(coordToNum(size, c));
    c = { col: c.col + d.dCol, row: c.row + d.dRow };
  }
  return out;
}

function buildGeometry(variant: Variant): Geometry {
  const size = boardSize(variant);
  const squares = squareCount(variant);
  // Индекс 0 не используется: поля нумеруются с 1.
  const rays: (readonly (readonly number[])[])[] = [[]];
  for (let n = 1; n <= squares; n += 1) {
    const c = numToCoord(size, n);
    rays.push(DIRS.map((d) => buildRay(size, c, d)));
  }
  return { size, squares, rays };
}

const GEOMETRY: Readonly<Record<Variant, Geometry>> = {
  russian: buildGeometry('russian'),
  international: buildGeometry('international'),
};

export function geometry(variant: Variant): Geometry {
  return GEOMETRY[variant];
}

/** Лучи из поля n во всех четырёх направлениях. */
export function raysFrom(variant: Variant, n: number): readonly (readonly number[])[] {
  return GEOMETRY[variant].rays[n] ?? [];
}

/** Последний ряд для простых данного цвета (ряд превращения). */
export function isPromotionSquare(variant: Variant, color: Color, n: number): boolean {
  const g = GEOMETRY[variant];
  const half = g.size / 2;
  return color === 'white' ? n <= half : n > g.squares - half;
}

/** Направление «вперёд» для простой: белые вверх (dRow = +1), чёрные вниз. */
export function isForward(color: Color, d: Dir): boolean {
  return color === 'white' ? d.dRow > 0 : d.dRow < 0;
}

export function opponent(color: Color): Color {
  return color === 'white' ? 'black' : 'white';
}
