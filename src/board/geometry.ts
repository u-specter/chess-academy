import type { Orientation, Square } from './types';

const FILES = 'abcdefghij';

export function squareName(fileIndex: number, rank: number): Square {
  return `${FILES.charAt(fileIndex)}${rank}`;
}

export function parseSquare(sq: Square): { file: number; rank: number } {
  return { file: FILES.indexOf(sq.charAt(0)), rank: Number(sq.slice(1)) };
}

/** a1 тёмная на любой доске (DESIGN.md). */
export function isDarkSquare(sq: Square): boolean {
  const { file, rank } = parseSquare(sq);
  return (file + rank) % 2 === 1;
}

/** Клетки в порядке отрисовки: слева направо, сверху вниз, с учётом стороны снизу. */
export function squaresTopDown(n: number, orientation: Orientation): Square[] {
  const out: Square[] = [];
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const file = orientation === 'white' ? col : n - 1 - col;
      const rank = orientation === 'white' ? n - row : row + 1;
      out.push(squareName(file, rank));
    }
  }
  return out;
}

export interface RectLike {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Клетка под точкой (координаты экрана) или null, если точка вне доски. */
export function squareAt(x: number, y: number, rect: RectLike, n: number, orientation: Orientation): Square | null {
  const col = Math.floor(((x - rect.left) / rect.width) * n);
  const row = Math.floor(((y - rect.top) / rect.height) * n);
  if (col < 0 || row < 0 || col >= n || row >= n) return null;
  return squaresTopDown(n, orientation)[row * n + col] ?? null;
}
