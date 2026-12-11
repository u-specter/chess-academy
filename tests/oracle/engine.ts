// Общий интерфейс «движка» для стенда: оракулы и наше ядро приводятся к нему одинаково.
import type { Position, Variant } from '../../src/draughts/types';
import type { CanonMove } from './canon';

export interface MoveEngine<M extends CanonMove = CanonMove> {
  readonly name: string;
  readonly variants: readonly Variant[];
  /** Легальные ходы в нашей нумерации; пути с одинаковым ключом уже схлопнуты. */
  moves(pos: Position): M[];
  /** Позиция после хода (у оракулов — применение средствами стенда). */
  apply(pos: Position, move: M): Position;
}

/** perft: число листьев на глубине depth; сторона без ходов — лист без продолжений (0 при depth ≥ 1). */
export function perft<M extends CanonMove>(engine: MoveEngine<M>, pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = engine.moves(pos);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) nodes += perft(engine, engine.apply(pos, m), depth - 1);
  return nodes;
}
