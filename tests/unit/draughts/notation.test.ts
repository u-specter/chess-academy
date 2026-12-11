/**
 * «Золотые» тесты нотации шашек: нумерация полей, запись ходов, PDN FEN.
 * Нумерация — CONTRACT.md «Нумерация полей» и FMJD 2.6 (1–50 построчно сверху, слева направо);
 * для 8×8 — та же схема, как в lidraughts (05 §4.4: 1 = b8 … 32 = g1, c3-d4 = 22-18).
 * Номера ниже сверены формулой 05 §3.1: num = (N − ряд)·N/2 + ⌊колонка/2⌋ + 1.
 */
import { describe, expect, it } from 'vitest';
import {
  algToSquare,
  applyMove,
  legalMoves,
  moveToText,
  parseFen,
  squareToAlg,
  startPosition,
  toFen,
} from '../../../src/draughts';
import type { Move, Variant } from '../../../src/draughts/types';
import { build, snapshot, sq, VARIANTS } from './helpers';

function thrownBy(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
}

const SIZE: Record<Variant, number> = { russian: 32, international: 50 };

describe('squareToAlg / algToSquare', () => {
  // CONTRACT: 10×10 1=b10, 5=j10, 46=a1, 50=i1; FMJD 2.6: концы большой дороги — 5 и 46.
  it.each([
    [1, 'b10'], [2, 'd10'], [5, 'j10'], [6, 'a9'], [10, 'i9'], [11, 'b8'], [13, 'f8'], [26, 'a5'],
    [28, 'e5'], [31, 'b4'], [32, 'd4'], [35, 'j4'], [37, 'c3'], [45, 'j2'], [46, 'a1'], [50, 'i1'],
  ] as const)('international %i ↔ %s', (n, name) => {
    expect(squareToAlg('international', n)).toBe(name);
    expect(algToSquare('international', name)).toBe(n);
  });

  // CONTRACT: 8×8 1=b8, 4=h8, 29=a1, 32=g1, g5=16; Минспорт 6.1.6: белые на a1…h2 = 21–32.
  it.each([
    [1, 'b8'], [4, 'h8'], [5, 'a7'], [8, 'g7'], [11, 'f6'], [12, 'h6'], [15, 'e5'], [16, 'g5'],
    [18, 'd4'], [21, 'a3'], [22, 'c3'], [25, 'b2'], [28, 'h2'], [29, 'a1'], [32, 'g1'],
  ] as const)('russian %i ↔ %s', (n, name) => {
    expect(squareToAlg('russian', n)).toBe(name);
    expect(algToSquare('russian', name)).toBe(n);
  });

  it.each(VARIANTS)('%s: полная таблица — взаимно однозначно и совпадает с формулой', (variant) => {
    const names = Array.from({ length: SIZE[variant] }, (_, i) => squareToAlg(variant, i + 1));
    expect(new Set(names).size).toBe(SIZE[variant]);
    names.forEach((name, i) => {
      expect(algToSquare(variant, name)).toBe(i + 1);
      expect(sq(variant, name)).toBe(i + 1);
    });
  });

  it.each([
    ['russian', 0], ['russian', 33], ['russian', -1], ['russian', 1.5], ['russian', Number.NaN],
    ['international', 0], ['international', 51],
  ] as const)('squareToAlg(%s, %d) → RangeError', (variant, n) => {
    expect(() => squareToAlg(variant, n)).toThrow(RangeError);
  });

  // Светлые поля (a1 тёмное ⇒ a2, b1 светлые) и поля вне доски.
  it.each([
    ['russian', 'a2'], ['russian', 'b1'], ['russian', 'i1'], ['russian', 'b10'], ['russian', 'a0'],
    ['russian', ''], ['russian', 'c3x'], ['international', 'a2'], ['international', 'k1'],
    ['international', 'b11'], ['international', 'j1'],
  ] as const)('algToSquare(%s, %j) → RangeError', (variant, name) => {
    expect(() => algToSquare(variant, name)).toThrow(RangeError);
  });
});

const quiet = (from: number, to: number): Move => ({ from, to, path: [to], captured: [], promotes: false });
const capture = (from: number, path: number[], captured: number[]): Move => ({
  from, to: path[path.length - 1]!, path, captured, promotes: false,
});

describe('moveToText', () => {
  // CONTRACT: official — russian буквенно-цифровая (Минспорт 6.1.6), international — номера (FMJD).
  const rQuiet = quiet(22, 18); // c3-d4
  const rCap = capture(22, [15, 8], [18, 11]); // c3:e5:g7, взяты d4, f6
  const iQuiet = quiet(32, 28); // d4-e5
  const iCap = capture(28, [37], [32]); // e5:c3, взята d4 (05 §3.2 a)
  const iMulti = capture(11, [2, 13], [7, 8]); // b8:d10:f8, взяты c9, e9 (05 §3.2 d)

  it.each([
    ['russian', rQuiet, undefined, 'c3-d4'],
    ['russian', rQuiet, 'official', 'c3-d4'],
    ['russian', rQuiet, 'algebraic', 'c3-d4'],
    ['russian', rQuiet, 'numeric', '22-18'],
    ['russian', rCap, 'official', 'c3:e5:g7'],
    ['russian', rCap, 'algebraic', 'c3:e5:g7'],
    ['russian', rCap, 'numeric', '22x8'],
    ['international', iQuiet, undefined, '32-28'],
    ['international', iQuiet, 'official', '32-28'],
    ['international', iQuiet, 'numeric', '32-28'],
    ['international', iQuiet, 'algebraic', 'd4-e5'],
    ['international', iCap, 'official', '28x37'],
    ['international', iCap, 'algebraic', 'e5:c3'],
    ['international', iMulti, 'official', '11x13'],
    ['international', iMulti, 'algebraic', 'b8:d10:f8'],
  ] as const)('%s %j стиль %s → %s', (variant, move, style, text) => {
    expect(moveToText(variant, move, style)).toBe(text);
  });

  it('ход, полученный из ядра, записывается так же (взятие назад из 05 §3.2 a)', () => {
    const pos = build('international', 'white', { w: ['e5'], b: ['d4', 'j10'] });
    expect(legalMoves(pos).map((m: Move) => moveToText('international', m))).toEqual(['28x37']);
  });
});

describe('parseFen', () => {
  it('международный пример из CONTRACT: простые, дамка, ход белых', () => {
    const pos = parseFen('international', 'W:W31,32,K45:B1,2');
    expect(pos.variant).toBe('international');
    expect(pos.turn).toBe('white');
    expect([...pos.pieces.entries()].sort(([a], [b]) => a - b)).toEqual([
      [1, { color: 'black', king: false }],
      [2, { color: 'black', king: false }],
      [31, { color: 'white', king: false }],
      [32, { color: 'white', king: false }],
      [45, { color: 'white', king: true }],
    ]);
  });

  it.each([
    ['international', 'W:W31-50:B1-20'],
    ['russian', 'W:W21-32:B1-12'],
  ] as const)('%s: диапазоны %s дают начальную позицию', (variant, fen) => {
    expect(snapshot(parseFen(variant, fen))).toBe(snapshot(startPosition(variant)));
  });

  it("ход 'B' и пустая сторона: 'W:W:BK22' — только чёрная дамка c3 (05 §4.1)", () => {
    const pos = parseFen('russian', 'W:W:BK22');
    expect(pos.turn).toBe('white');
    expect([...pos.pieces.entries()]).toEqual([[22, { color: 'black', king: true }]]);
    expect(parseFen('russian', 'B:WK16:B4').turn).toBe('black');
  });

  it('диапазон и отдельные номера вместе', () => {
    const pos = parseFen('international', 'B:W31-33,K45:B1');
    expect(snapshot(pos)).toBe(
      snapshot(build('international', 'black', { w: ['b4', 'd4', 'f4'], wk: ['j2'], b: ['b10'] })),
    );
  });

  it.each([
    ['russian', ''],
    ['russian', 'garbage'],
    ['russian', 'X:W21:B1'],
    ['russian', 'W:W33:B1'],
    ['russian', 'W:W0:B1'],
    ['russian', 'W:Wa:B1'],
    ['russian', 'W:W21,K:B1'],
    ['russian', 'W:W21:B21'],
    ['international', 'W:W51:B1'],
    ['international', 'W:W31-55:B1'],
  ] as const)('%s: %j → Error', (variant, fen) => {
    // Нужна осмысленная ошибка разбора, а не случайный TypeError из-за падения парсера.
    const error = thrownBy(() => parseFen(variant, fen));
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(TypeError);
  });
});

describe('toFen', () => {
  // CONTRACT: канонический вид — номера по возрастанию, K перед номером дамки.
  it.each([
    ['international', 'W:W31,32,K45:B1,2'],
    ['russian', 'B:WK16:B4'],
    ['international', 'B:W13:B5'],
    ['russian', 'W:W:BK22'],
  ] as const)('%s: %s → parseFen → toFen без изменений', (variant, fen) => {
    expect(toFen(parseFen(variant, fen))).toBe(fen);
  });

  it('сортирует номера по возрастанию, дамки — среди простых', () => {
    expect(toFen(parseFen('international', 'W:WK45,32,31:B2,1'))).toBe('W:W31,32,K45:B1,2');
  });

  it.each(VARIANTS)('%s: начальная позиция переживает toFen → parseFen', (variant) => {
    const start = startPosition(variant);
    expect(snapshot(parseFen(variant, toFen(start)))).toBe(snapshot(start));
  });

  // FEN после ходов из 05 §4.1 (scaladraughts): d 8×8 → 'B:WK16:B4' (концовка на g5 = 16),
  // d 10×10 → 'B:W13:B5' (простая на f8 = 13, FMJD 4.15), e2 → 'W:W:BK22' (дамка на c3 = 22).
  it('russian d: после b6:d8:g5 — B:WK16:B4', () => {
    const pos = build('russian', 'white', { w: ['b6'], b: ['c7', 'f6', 'h8'] });
    const m = legalMoves(pos).find((x: Move) => x.to === sq('russian', 'g5'))!;
    expect(toFen(applyMove(pos, m))).toBe('B:WK16:B4');
  });
  it('international d: после b8:d10:f8 — B:W13:B5', () => {
    const pos = build('international', 'white', { w: ['b8'], b: ['c9', 'e9', 'j10'] });
    expect(toFen(applyMove(pos, legalMoves(pos)[0]!))).toBe('B:W13:B5');
  });
  it('russian e2: после a5:…:c3 — W:W:BK22', () => {
    const pos = build('russian', 'black', { b: ['a5'], w: ['b4', 'd2', 'f2', 'f4', 'd4'] });
    const m = legalMoves(pos).find((x: Move) => x.to === sq('russian', 'c3'))!;
    expect(toFen(applyMove(pos, m))).toBe('W:W:BK22');
  });
});
