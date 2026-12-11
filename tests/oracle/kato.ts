// Оракул draughts.js 0.1.0 (Kato-111, MIT, только 10×10, FMJD Annex 1).
// Нумерация Kato — FMJD 2.6 (1–50, 1 = b10, 46 = a1), совпадает с нашей: перевод не нужен.
// FEN Kato — PDN 'W:W31,K45:B1' (research/05 §4.4), такой же строит стенд.
import { Draughts } from 'draughts.js';
import type { Position } from '../../src/draughts/types';
import type { CanonMove } from './canon';
import { dedupe } from './canon';
import type { MoveEngine } from './engine';
import { applyCanon, harnessFen } from './position';

/** Все пути Kato (verbose), без схлопывания. promotes — флаг Kato `promotion` у простой. */
export function katoPaths(pos: Position): CanonMove[] {
  if (pos.variant !== 'international') throw new Error('draughts.js (Kato) — только международные шашки');
  const game = new Draughts(harnessFen(pos));
  return game.moves({ verbose: true }).map((m) => ({
    from: m.from,
    to: m.to,
    captured: [...m.captured],
    promotes: m.piece === 'm' && m.promotion,
  }));
}

/**
 * Сверка флага Kato `promotion` с доской после хода средствами самого Kato.
 * Возвращает ходы (SAN), у которых флаг и итоговая фигура расходятся.
 */
export function katoPromotionMismatches(pos: Position): string[] {
  const fen = harnessFen(pos);
  return new Draughts(fen)
    .moves({ verbose: true })
    .filter((m) => {
      const game = new Draughts(fen);
      game.move({ from: m.from, path: [...m.path] });
      const kingAfter = game.get(m.to)?.type === 'k';
      return (m.piece === 'm' && kingAfter) !== (m.piece === 'm' && m.promotion);
    })
    .map((m) => m.san);
}

export const kato: MoveEngine = {
  name: 'draughts.js@0.1.0 (Kato-111)',
  variants: ['international'],
  moves: (pos) => dedupe(katoPaths(pos)),
  apply: applyCanon,
};
