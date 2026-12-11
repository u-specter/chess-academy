/**
 * Легальные ходы: обязательное взятие, большинство (только international), схлопывание путей.
 * Источники: Минспорт 6.1.4.3–6.1.4.5, 6.1.5.3, 6.1.5.14; FMJD 3.4, 3.9, 4.2, 4.13 (research/05 §1).
 */
import { DIRS, isForward, isPromotionSquare, raysFrom } from './board';
import { allCaptureSequences } from './captures';
import type { CaptureSequence, Move, Piece, Position } from './types';

/** Тихие ходы одной фигуры: простая — на соседнее поле вперёд, дамка — на любое свободное поле диагонали. */
function quietMovesFrom(pos: Position, from: number, piece: Piece): Move[] {
  const out: Move[] = [];
  raysFrom(pos.variant, from).forEach((ray, d) => {
    if (!piece.king && !isForward(piece.color, DIRS[d]!)) return;
    for (const to of ray) {
      if (pos.pieces.has(to)) break;
      const promotes = !piece.king && isPromotionSquare(pos.variant, piece.color, to);
      out.push({ from, to, path: [to], captured: [], promotes });
      if (!piece.king) break;
    }
  });
  return out;
}

function quietMoves(pos: Position): Move[] {
  return [...pos.pieces.entries()]
    .filter(([, p]) => p.color === pos.turn)
    .flatMap(([n, p]) => quietMovesFrom(pos, n, p));
}

/** FMJD 4.13: бить наибольшее число фигур (дамка = 1). В русских шашках — свободный выбор (6.1.5.14). */
export function applyMajority(pos: Position, seqs: readonly Move[]): Move[] {
  if (pos.variant !== 'international' || seqs.length === 0) return [...seqs];
  const most = Math.max(...seqs.map((m) => m.captured.length));
  return seqs.filter((m) => m.captured.length === most);
}

/** Все легальные пути (взятия — каждый маршрут отдельно; тихие ходы — если взятий нет). */
export function legalSequences(pos: Position): CaptureSequence[] {
  const captures = allCaptureSequences(pos);
  return captures.length > 0 ? applyMajority(pos, captures) : quietMoves(pos);
}

/** `${from}-${to}` для хода, `${from}x${to}[${взятые по возрастанию}]` для взятия (CONTRACT). */
export function moveKey(m: Move): string {
  if (m.captured.length === 0) return `${m.from}-${m.to}`;
  const sorted = [...m.captured].sort((a, b) => a - b);
  return `${m.from}x${m.to}[${sorted.join(',')}]`;
}

/** Легальные ходы: пути с одинаковыми from/to/множеством взятых схлопнуты в один (FMJD 4.8; 05 §3.1). */
export function legalMoves(pos: Position): Move[] {
  const byKey = new Map<string, Move>();
  for (const m of legalSequences(pos)) {
    const k = moveKey(m);
    if (!byKey.has(k)) byKey.set(k, m);
  }
  return [...byKey.values()];
}
