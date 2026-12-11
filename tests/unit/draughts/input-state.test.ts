import { describe, expect, it } from 'vitest';
import { applyMove, moveToText, parseFen } from '../../../src/draughts/index';
import { boardPieces, ghostSquares, rejectReason, step, targetsFor } from '../../../src/draughts/ui/input-state';
import { algToSquare } from '../../../src/draughts/notation';
import type { Move, Position } from '../../../src/draughts/types';
import type { PartialInput, StepResult } from '../../../src/draughts/ui/input-state';

function done(r: StepResult): Move {
  if (r.kind !== 'done') throw new Error(`ожидался завершённый ход, получено ${r.kind}`);
  return r.move;
}

function part(r: StepResult): PartialInput {
  if (r.kind !== 'partial') throw new Error(`ожидалось начатое взятие, получено ${r.kind}`);
  return r.input;
}

/** Позиция из алгебраических клеток (как в макете Puzzle.dc.html). */
function pos(variant: 'russian' | 'international', turn: 'W' | 'B', white: string[], black: string[]): Position {
  const n = (s: string) => (s.startsWith('K') ? `K${algToSquare(variant, s.slice(1))}` : String(algToSquare(variant, s)));
  return parseFen(variant, `${turn}:W${white.map(n).join(',')}:B${black.map(n).join(',')}`);
}

describe('ввод на доске: задача из макета (русские)', () => {
  // Puzzle.dc.html: белые a1, b2, c3, g1; чёрные a5, e5, h6; решение 1. c3-b4 a5:c3 2. b2:d4:f6
  const start = pos('russian', 'W', ['a1', 'b2', 'c3', 'g1'], ['a5', 'e5', 'h6']);

  it('решение из макета проходит целиком и бьёт две шашки', () => {
    const r1 = step(start, null, 'c3', 'b4');
    expect(r1.kind).toBe('done');
    const p1 = applyMove(start, done(r1));
    // Минспорт 6.1.5.3: бить обязательно — у чёрных только a5:c3
    expect(targetsFor(p1, null, 'a5')).toEqual(['c3']);
    expect(rejectReason(p1, 'h6', null)).toBe('must-capture');
    const r2 = step(p1, null, 'a5', 'c3');
    const p2 = applyMove(p1, done(r2));
    // Второй ход белых: b2:d4 — промежуточное поле, дальше f6
    const r3 = step(p2, null, 'b2', 'd4');
    expect(r3.kind).toBe('partial');
    const partial = part(r3);
    expect(boardPieces(p2, partial).d4).toBe('w');
    expect(boardPieces(p2, partial).b2).toBeUndefined();
    expect(ghostSquares(p2, partial)).toEqual(['c3']);
    expect(targetsFor(p2, partial, 'd4')).toEqual(['f6']);
    const r4 = step(p2, partial, 'd4', 'f6');
    expect(r4.kind).toBe('done');
    const move = done(r4);
    expect(move.captured).toHaveLength(2);
    expect(moveToText('russian', move)).toBe('b2:d4:f6');
  });

  it('тап сразу по конечному полю единственного маршрута завершает взятие', () => {
    const p1 = applyMove(start, done(step(start, null, 'c3', 'b4')));
    const p2 = applyMove(p1, done(step(p1, null, 'a5', 'c3')));
    expect(step(p2, null, 'b2', 'f6').kind).toBe('done');
  });
});

describe('ввод на доске: международные (задача из макета)', () => {
  // Puzzle.dc.html: белые a1, b2, c3, g1, i3; чёрные a5, e5, h8, j8; c3-b4 a5:c3 b2:d4:f6
  const start = pos('international', 'W', ['a1', 'b2', 'c3', 'g1', 'i3'], ['a5', 'e5', 'h8', 'j8']);

  it('решение легально, финальное взятие бьёт две шашки', () => {
    const p1 = applyMove(start, done(step(start, null, 'c3', 'b4')));
    const p2 = applyMove(p1, done(step(p1, null, 'a5', 'c3')));
    const r = step(p2, null, 'b2', 'f6');
    expect(r.kind).toBe('done');
    const move = done(r);
    expect(move.captured).toHaveLength(2);
  });
});

describe('ввод на доске: объяснения', () => {
  it('чужая шашка — «не ваша»', () => {
    const p = pos('russian', 'W', ['c3'], ['f6']);
    expect(rejectReason(p, 'f6', null)).toBe('not-your-piece');
  });

  it('тап по пустой клетке без выбора — не ошибка', () => {
    const p = pos('russian', 'W', ['c3'], ['f6']);
    expect(rejectReason(p, 'e3', null)).toBeNull();
  });

  it('недоступная клетка при выбранной шашке — «так нельзя»', () => {
    const p = pos('russian', 'W', ['c3'], ['f6']);
    expect(rejectReason(p, 'c5', 'c3')).toBe('blocked');
  });
});
