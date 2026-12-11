// @vitest-environment node
// Проверка вспомогательного кода стенда: геометрия, генератор, отчёт о расхождениях.
import { describe, expect, it } from 'vitest';
import { canonKey } from './canon';
import { compareEngines, formatResult } from './compare';
import { fromSquare64 } from './damka';
import type { MoveEngine } from './engine';
import { algOf, squareOfAlg } from './geometry';
import { fromPoint, narabe, toPoint } from './narabe';
import { harnessFen, isManOnPromotionRank } from './position';
import { randomPositions } from './random-position';

describe('нумерация полей стенда', () => {
  // CONTRACT.md «Нумерация полей»: 1 = b8, 4 = h8, 29 = a1, 32 = g1, g5 = 16
  it.each([[1, 'b8'], [4, 'h8'], [29, 'a1'], [32, 'g1'], [16, 'g5']])('8×8: %i = %s', (n, s) => {
    expect(algOf('russian', n)).toBe(s);
    expect(squareOfAlg('russian', s)).toBe(n);
  });
  // FMJD 2.6 / CONTRACT.md: 1 = b10, 5 = j10, 46 = a1, 50 = i1; 28 = e5, 32 = d4 (05 §3.2 a)
  it.each([[1, 'b10'], [5, 'j10'], [46, 'a1'], [50, 'i1'], [28, 'e5'], [32, 'd4']])('10×10: %i = %s', (n, s) => {
    expect(algOf('international', n)).toBe(s);
    expect(squareOfAlg('international', s)).toBe(n);
  });
  it('светлое поле — RangeError', () => {
    expect(() => squareOfAlg('russian', 'a2')).toThrow(RangeError);
  });
  it('narabe: row 0 — верхний ряд; туда-обратно для всех полей', () => {
    expect(toPoint('russian', 1)).toEqual({ row: 0, col: 1 });
    expect(toPoint('international', 46)).toEqual({ row: 9, col: 0 });
    for (const v of ['russian', 'international'] as const) {
      const n = v === 'russian' ? 32 : 50;
      for (let sq = 1; sq <= n; sq++) expect(fromPoint(v, toPoint(v, sq))).toBe(sq);
    }
  });
  it('damka: индекс 0…63 от a1 (a1 = 0, h8 = 63, g5 = 38)', () => {
    expect(fromSquare64(0)).toBe(29);
    expect(fromSquare64(63)).toBe(4);
    expect(fromSquare64(38)).toBe(16);
  });
});

describe('генератор случайных позиций', () => {
  it('детерминирован и соблюдает ограничения 05 §3.3', () => {
    const a = randomPositions('russian', 1007, 200);
    expect(a.map(harnessFen)).toEqual(randomPositions('russian', 1007, 200).map(harnessFen));
    for (const [variant, max] of [['russian', 14], ['international', 22]] as const) {
      for (const pos of randomPositions(variant, 2007, 300)) {
        const pieces = [...pos.pieces.entries()];
        expect(pieces.length).toBeGreaterThanOrEqual(2);
        expect(pieces.length).toBeLessThanOrEqual(max);
        expect(new Set(pieces.map(([, p]) => p.color)).size).toBe(2);
        expect(pieces.some(([sq, p]) => isManOnPromotionRank(variant, sq, p))).toBe(false);
      }
    }
  });
});

describe('отчёт о расхождениях', () => {
  it('ключ хода — формат moveKey контракта, взятые по возрастанию чисел', () => {
    expect(canonKey({ from: 32, to: 28, captured: [] })).toBe('32-28');
    expect(canonKey({ from: 38, to: 18, captured: [33, 23] })).toBe('38x18[23,33]');
    expect(canonKey({ from: 9, to: 16, captured: [11, 6] })).toBe('9x16[6,11]');
  });

  it('сломанный движок даёт читаемый отчёт с FEN и списками ходов', () => {
    // Намеренно сломанный «кандидат»: теряет последний ход и выдумывает превращение у первого.
    const broken: MoveEngine = {
      name: 'сломанный',
      variants: ['russian'],
      moves: (pos) => {
        const ms = narabe.moves(pos);
        return ms.slice(0, -1).map((m, i) => (i === 0 ? { ...m, promotes: !m.promotes } : m));
      },
      apply: narabe.apply,
    };
    const positions = randomPositions('russian', 1007, 20);
    const result = compareEngines(narabe, broken, positions);
    expect(result.mismatchCount).toBeGreaterThan(0);
    const text = formatResult(result);
    expect(text).toContain(`FEN ${result.mismatches[0]!.fen}`);
    expect(text).toMatch(/нет у сломанный:\n {6}\d+[-x]/);
    expect(text).toMatch(/лишние у сломанный:\n {6}\d+[-x].*=K/);
  });
});
