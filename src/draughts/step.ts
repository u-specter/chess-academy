import { toFen } from './fen';
import { legalSequences } from './movegen';
import { applyMove } from './position';
import type { Position } from './types';

/**
 * Получается ли next из prev одним полным ходом: 'capture' (взятие любой длины), 'move' или null
 * (новая задача, сброс, отмена). Многоударное взятие — один ход: доска меняет позицию только по завершении.
 */
export function stepBetween(prev: Position, next: Position): 'move' | 'capture' | null {
  if (prev.variant !== next.variant) return null;
  const target = toFen(next);
  for (const m of legalSequences(prev)) {
    if (toFen(applyMove(prev, m)) === target) return m.captured.length > 0 ? 'capture' : 'move';
  }
  return null;
}
