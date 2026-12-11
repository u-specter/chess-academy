/**
 * «Золотые» тесты пошагового ввода (CONTRACT.md «Пошаговый ввод»): тап по шашке, затем поля приземления по одному.
 * Позиции и ожидаемые наборы — те же, что в rules.test.ts (05 §3.2 и собственные, сверенные с ref.js и оракулами).
 */
import { describe, expect, it } from 'vitest';
import {
  explainIllegal,
  inputComplete,
  inputGhosts,
  inputTargets,
  startPosition,
} from '../../../src/draughts';
import type { Position, Variant } from '../../../src/draughts/types';
import { build, canon, key, sortedNums, sq, sqs } from './helpers';

/** Обёртки: всё в буквенно-цифровой записи, результат — отсортированные номера. */
function targets(pos: Position, from: string, path: readonly string[]): number[] {
  return sortedNums(inputTargets(pos, sq(pos.variant, from), sqs(pos.variant, path)));
}
function ghosts(pos: Position, from: string, path: readonly string[]): number[] {
  return sortedNums(inputGhosts(pos, sq(pos.variant, from), sqs(pos.variant, path)));
}
function complete(pos: Position, from: string, path: readonly string[]) {
  return inputComplete(pos, sq(pos.variant, from), sqs(pos.variant, path));
}
function explain(pos: Position, from: string, to: string) {
  return explainIllegal(pos, sq(pos.variant, from), sq(pos.variant, to));
}
const nums = (v: Variant, names: readonly string[]): number[] => sortedNums(sqs(v, names));

describe('тихий ход (path = [])', () => {
  const start = (): Position => startPosition('russian');

  it('c3 из начальной позиции: цели b4, d4; призраков нет', () => {
    expect(targets(start(), 'c3', [])).toEqual(nums('russian', ['b4', 'd4']));
    expect(ghosts(start(), 'c3', [])).toEqual([]);
    expect(complete(start(), 'c3', [])).toBeNull();
  });

  it('c3 → d4 завершает ход, дальше целей нет', () => {
    expect(complete(start(), 'c3', ['d4'])).toEqual({
      from: sq('russian', 'c3'), to: sq('russian', 'd4'), path: [sq('russian', 'd4')], captured: [], promotes: false,
    });
    expect(targets(start(), 'c3', ['d4'])).toEqual([]);
  });

  it('international: j4 из начала — только i5; запертая a1 — пусто', () => {
    const s = startPosition('international');
    expect(targets(s, 'j4', [])).toEqual(nums('international', ['i5']));
    expect(targets(s, 'a1', [])).toEqual([]);
  });

  it('чужая фигура или пустое поле — целей нет', () => {
    expect(targets(start(), 'b6', [])).toEqual([]);
    expect(targets(start(), 'd4', [])).toEqual([]);
  });
});

describe('обязательное взятие и большинство', () => {
  it('фигура без взятия не получает целей, бьющая — только поле за взятой (Минспорт 6.1.5.3)', () => {
    const pos = build('russian', 'white', { w: ['c3', 'a1'], b: ['d4', 'h8'] });
    expect(targets(pos, 'a1', [])).toEqual([]);
    expect(targets(pos, 'c3', [])).toEqual(nums('russian', ['e5']));
  });

  const c = { w: ['e3'], b: ['d4', 'f4', 'f6'] }; // 05 §3.2 c
  it('international: от e3 только g5 (FMJD 4.13), затем e7', () => {
    const pos = build('international', 'white', c);
    expect(targets(pos, 'e3', [])).toEqual(nums('international', ['g5']));
    expect(targets(pos, 'e3', ['g5'])).toEqual(nums('international', ['e7']));
    expect(complete(pos, 'e3', ['g5'])).toBeNull();
    expect(ghosts(pos, 'e3', ['g5'])).toEqual(nums('international', ['f4']));
  });
  it('russian: от e3 и c5, и g5 (Минспорт 6.1.5.14); e3:c5 — законченный ход', () => {
    const pos = build('russian', 'white', c);
    expect(targets(pos, 'e3', [])).toEqual(nums('russian', ['c5', 'g5']));
    const m = complete(pos, 'e3', ['c5']);
    expect(m && canon(m)).toBe(key('russian', 'e3', 'c5', ['d4']));
    expect(complete(pos, 'e3', ['g5'])).toBeNull();
  });
});

describe('многоходовое взятие по одному полю: russian e2 (05 §3.2, сокращённая реконструкция)', () => {
  const pos = build('russian', 'black', { b: ['a5'], w: ['b4', 'd2', 'f2', 'f4', 'd4'] });
  const v: Variant = 'russian';
  const routeA = ['c3', 'e1', 'g3', 'e5'];

  it.each([
    [[], ['c3']],
    [['c3'], ['e1', 'e5']],
    // На e1 простая стала дамкой (Минспорт 6.1.5.15); строго (05 §1.3): только g3, не h4.
    [['c3', 'e1'], ['g3']],
    [['c3', 'e1', 'g3'], ['e5']],
    [routeA, ['a1', 'b2', 'c3']],
    [[...routeA, 'a1'], []],
    [['c3', 'e5'], ['g3']],
    [['c3', 'e5', 'g3'], ['e1']],
    [['c3', 'e5', 'g3', 'e1'], ['c3']],
  ] as const)('после %j → цели %j', (path, expected) => {
    expect(targets(pos, 'a5', path)).toEqual(nums(v, expected));
  });

  it.each([
    [[], []],
    [['c3'], ['b4']],
    [['c3', 'e1'], ['b4', 'd2']],
    [['c3', 'e1', 'g3'], ['b4', 'd2', 'f2']],
    [routeA, ['b4', 'd2', 'f2', 'f4']],
    [[...routeA, 'b2'], ['b4', 'd2', 'd4', 'f2', 'f4']],
    [['c3', 'e5'], ['b4', 'd4']],
  ] as const)('призраки после %j: %j (взятые остаются до конца хода, 6.1.5.12)', (path, expected) => {
    expect(ghosts(pos, 'a5', path)).toEqual(nums(v, expected));
  });

  it('inputComplete: null на каждом шаге, ход — в конце', () => {
    for (let i = 0; i <= routeA.length; i += 1) {
      expect(complete(pos, 'a5', routeA.slice(0, i))).toBeNull();
    }
    const m = complete(pos, 'a5', [...routeA, 'a1']);
    expect(m).not.toBeNull();
    expect(m!.from).toBe(sq(v, 'a5'));
    expect(m!.to).toBe(sq(v, 'a1'));
    expect(m!.path).toEqual(sqs(v, [...routeA, 'a1']));
    expect(m!.captured).toEqual(sqs(v, ['b4', 'd2', 'f2', 'f4', 'd4']));
    expect(m!.promotes).toBe(true);
  });

  it('второй маршрут на c3 тоже завершает ход с теми же 5 взятыми', () => {
    const m = complete(pos, 'a5', ['c3', 'e5', 'g3', 'e1', 'c3']);
    expect(m && canon(m)).toBe(key(v, 'a5', 'c3', ['b4', 'd2', 'd4', 'f2', 'f4']));
    expect(m!.promotes).toBe(true);
  });

  it('путь, не ведущий к легальному ходу: целей нет, хода нет', () => {
    expect(targets(pos, 'a5', ['b6'])).toEqual([]);
    expect(complete(pos, 'a5', ['b6'])).toBeNull();
    expect(targets(pos, 'a5', ['c3', 'h4'])).toEqual([]);
  });
});

describe('дальнобойная дамка: выбор поля с учётом строгой остановки', () => {
  const strict = { wk: ['a1'], b: ['c3', 'f4'] };
  it('russian: после c3 только e5 (05 §1.3), затем g3 или h2', () => {
    const pos = build('russian', 'white', strict);
    expect(targets(pos, 'a1', [])).toEqual(nums('russian', ['e5']));
    expect(complete(pos, 'a1', ['e5'])).toBeNull();
    expect(ghosts(pos, 'a1', ['e5'])).toEqual(nums('russian', ['c3']));
    expect(targets(pos, 'a1', ['e5'])).toEqual(nums('russian', ['g3', 'h2']));
    const m = complete(pos, 'a1', ['e5', 'h2']);
    expect(m && canon(m)).toBe(key('russian', 'a1', 'h2', ['c3', 'f4']));
  });
  it('international: последний отрезок — любое поле за f4: g3, h2, i1', () => {
    const pos = build('international', 'white', strict);
    expect(targets(pos, 'a1', [])).toEqual(nums('international', ['e5']));
    expect(targets(pos, 'a1', ['e5'])).toEqual(nums('international', ['g3', 'h2', 'i1']));
  });

  it.each([
    ['russian', 'a7', ['e5', 'f6', 'g7', 'h8']],
    ['international', 'a9', ['e5', 'f6', 'g7', 'h8', 'i9', 'j10']],
  ] as const)('%s b2: бой окончен — любое поле за d4 (FMJD 4.6, Минспорт 6.1.5.6)', (variant, black, lands) => {
    const pos = build(variant, 'white', { wk: ['a1'], b: ['d4', black] });
    expect(targets(pos, 'a1', [])).toEqual(nums(variant, lands));
    const m = complete(pos, 'a1', ['f6']);
    expect(m && canon(m)).toBe(key(variant, 'a1', 'f6', ['d4']));
  });

  it('russian d: простая на d8 стала дамкой — дальше g5 или h4 (Минспорт 6.1.5.15)', () => {
    const pos = build('russian', 'white', { w: ['b6'], b: ['c7', 'f6', 'h8'] });
    expect(targets(pos, 'b6', [])).toEqual(nums('russian', ['d8']));
    expect(complete(pos, 'b6', ['d8'])).toBeNull();
    expect(targets(pos, 'b6', ['d8'])).toEqual(nums('russian', ['g5', 'h4']));
  });
  it('international d: на d10 ход не закончен, дальше только f8 и простая (FMJD 4.15)', () => {
    const pos = build('international', 'white', { w: ['b8'], b: ['c9', 'e9', 'j10'] });
    expect(targets(pos, 'b8', ['d10'])).toEqual(nums('international', ['f8']));
    expect(complete(pos, 'b8', ['d10'])).toBeNull();
    expect(complete(pos, 'b8', ['d10', 'f8'])?.promotes).toBe(false);
  });
});

describe('explainIllegal', () => {
  const start = (): Position => startPosition('russian');

  it('легальный ход — null', () => {
    expect(explain(start(), 'c3', 'd4')).toBeNull();
  });
  it("чужая фигура — 'not-your-piece'", () => {
    expect(explain(start(), 'b6', 'a5')).toBe('not-your-piece');
    const blackToMove = build('russian', 'black', { w: ['c3'], b: ['f6'] });
    expect(explain(blackToMove, 'c3', 'd4')).toBe('not-your-piece');
  });
  it("пустое поле — 'not-your-piece' (своей фигуры там нет)", () => {
    expect(explain(start(), 'd4', 'e5')).toBe('not-your-piece');
  });

  describe("'must-capture' (Минспорт 6.1.5.3, FMJD 4.2)", () => {
    const pos = build('russian', 'white', { w: ['c3', 'a1'], b: ['d4', 'h8'] });
    it('тихий ход другой фигурой', () => expect(explain(pos, 'a1', 'b2')).toBe('must-capture'));
    it('тихий ход бьющей фигурой', () => expect(explain(pos, 'c3', 'b4')).toBe('must-capture'));
    it('само взятие — null', () => expect(explain(pos, 'c3', 'e5')).toBeNull());
  });

  describe("'majority' (FMJD 4.13) — только international", () => {
    const c = { w: ['e3'], b: ['d4', 'f4', 'f6'] };
    it('international: e3:c5 берёт меньше — majority', () => {
      expect(explain(build('international', 'white', c), 'e3', 'c5')).toBe('majority');
    });
    it('international: начало большего взятия e3→g5 — null', () => {
      expect(explain(build('international', 'white', c), 'e3', 'g5')).toBeNull();
    });
    it('russian: та же попытка законна (Минспорт 6.1.5.14)', () => {
      expect(explain(build('russian', 'white', c), 'e3', 'c5')).toBeNull();
    });
  });

  describe("'blocked'", () => {
    it('простая на поле, занятое своей шашкой (начальная позиция, a1→b2)', () => {
      expect(explain(start(), 'a1', 'b2')).toBe('blocked');
    });
    it('дамке мешает своя шашка на диагонали', () => {
      const pos = build('russian', 'white', { wk: ['a1'], w: ['d4'], b: ['h8'] });
      expect(explain(pos, 'a1', 'e5')).toBe('blocked');
      expect(explain(pos, 'a1', 'c3')).toBeNull();
    });
  });

  it('первое поле приземления многоходового взятия — null (e2: a5→c3)', () => {
    const pos = build('russian', 'black', { b: ['a5'], w: ['b4', 'd2', 'f2', 'f4', 'd4'] });
    expect(explain(pos, 'a5', 'c3')).toBeNull();
  });
});
