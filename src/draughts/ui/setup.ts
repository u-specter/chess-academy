import { algToSquare } from '../notation';
import type { Variant } from '../types';

/** FEN шашек из алгебраических клеток: дамка — с префиксом K ('Kc3'). Удобно для позиций из макетов и книг. */
export function fenFromAlgebraic(variant: Variant, turn: 'W' | 'B', white: readonly string[], black: readonly string[]): string {
  const list = (squares: readonly string[]) =>
    squares
      .map((s) => (s.startsWith('K') ? `K${algToSquare(variant, s.slice(1))}` : String(algToSquare(variant, s))))
      .join(',');
  return `${turn}:W${list(white)}:B${list(black)}`;
}
