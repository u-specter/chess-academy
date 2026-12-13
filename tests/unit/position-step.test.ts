import { describe, expect, it } from 'vitest';
import { ChessPosition } from '../../src/chess/position';
import { applyMove, legalSequences, parseFen } from '../../src/draughts';
import { stepBetween } from '../../src/draughts/step';

describe('ChessPosition.stepTo', () => {
  const start = ChessPosition.start();

  it('тихий ход и взятие', () => {
    const e4 = start.play('e2', 'e4')!.position;
    expect(start.stepTo(e4)).toBe('move');
    const d5 = e4.play('d7', 'd5')!.position;
    const exd5 = d5.play('e4', 'd5')!.position;
    expect(d5.stepTo(exd5)).toBe('capture');
  });

  it('рокировка и превращение — ход', () => {
    const castle = ChessPosition.fromFen('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(castle.stepTo(castle.play('e1', 'g1')!.position)).toBe('move');
    const promo = ChessPosition.fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(promo.stepTo(promo.play('a7', 'a8', 'q')!.position)).toBe('move');
  });

  it('отмена, два хода подряд и та же позиция — не один ход', () => {
    const e4 = start.play('e2', 'e4')!.position;
    const e5 = e4.play('e7', 'e5')!.position;
    expect(e4.stepTo(start)).toBeNull();
    expect(start.stepTo(e5)).toBeNull();
    expect(start.stepTo(ChessPosition.start())).toBeNull();
  });
});

describe('stepBetween (шашки)', () => {
  it('ход, взятие и не-ход', () => {
    const pos = parseFen('international', 'W:W28:B22,23,13');
    const seqs = legalSequences(pos);
    const longest = seqs.reduce((a, b) => (b.captured.length > a.captured.length ? b : a));
    const after = applyMove(pos, longest);
    expect(longest.captured.length).toBe(2);
    expect(stepBetween(pos, after)).toBe('capture');
    expect(stepBetween(after, pos)).toBeNull();

    const quiet = parseFen('russian', 'W:W22:B4');
    const moved = applyMove(quiet, legalSequences(quiet)[0]!);
    expect(stepBetween(quiet, moved)).toBe('move');
    expect(stepBetween(quiet, quiet)).toBeNull();
  });
});
