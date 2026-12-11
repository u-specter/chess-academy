/**
 * «Золотые» тесты правил шашек (веха M2). Контракт: src/draughts/CONTRACT.md.
 * Источники: research/05-draughts-rules-libs.md (§1 — тексты правил, §3.2 — позиции a–e2),
 * FMJD Annex 1 (международные), Правила Минспорта 2022 раздел 6.1 (русские).
 * Собственные позиции (строгая остановка, круговое взятие, «дамка = 1 фигура», превращение в конце взятия)
 * дополнительно сверены с эталоном ref.js из 05 §3.1 и оракулами narabe 1.5.0 / Kato draughts.js / damka.
 */
import { describe, expect, it } from 'vitest';
import {
  applyMove,
  gameResult,
  legalMoves,
  legalSequences,
  moveKey,
  startPosition,
} from '../../../src/draughts';
import type { Move, Position, Variant } from '../../../src/draughts/types';
import { build, canon, key, keySet, keysOf, snapshot, sq, sqs, VARIANTS } from './helpers';

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const piecesOf = (pos: Position, color: 'white' | 'black'): number[] =>
  [...pos.pieces.entries()].filter(([, p]) => p.color === color).map(([n]) => n).sort((a, b) => a - b);

/** Единственный легальный ход с данным полем назначения. */
function moveTo(pos: Position, to: string) {
  const found = legalMoves(pos).filter((m: Move) => m.to === sq(pos.variant, to));
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe('начальная позиция', () => {
  // CONTRACT «Нумерация»: 10×10 — чёрные 1–20, белые 31–50 (FMJD 2.8); 8×8 — белые 21–32, чёрные 1–12
  // (Минспорт 6.1.6: белые a1, a3, b2, c1, c3, d2, e1, e3, f2, g1, g3, h2 = поля 21–32).
  it.each([
    ['russian', range(21, 32), range(1, 12)],
    ['international', range(31, 50), range(1, 20)],
  ] as const)('%s: простые на своих полях, ход белых', (variant, white, black) => {
    const pos = startPosition(variant);
    expect(pos.variant).toBe(variant);
    expect(pos.turn).toBe('white');
    expect(piecesOf(pos, 'white')).toEqual(white);
    expect(piecesOf(pos, 'black')).toEqual(black);
    expect([...pos.pieces.values()].every((p) => !p.king)).toBe(true);
  });

  // 8×8: передний ряд a3,c3,e3,g3 → a3 только на b4, остальные по 2 хода = 7.
  // 10×10: передний ряд b4,d4,f4,h4,j4 → j4 только на i5, остальные по 2 = 9.
  it.each([
    ['russian', 7],
    ['international', 9],
  ] as const)('%s: из начальной позиции %i ходов, взятий нет', (variant, count) => {
    const moves = legalMoves(startPosition(variant));
    expect(moves).toHaveLength(count);
    expect(moves.every((m: Move) => m.captured.length === 0 && m.path.length === 1)).toBe(true);
  });

  it('russian: ходы белых из начала — c3-b4/d4 и т.д. (ключи)', () => {
    const v: Variant = 'russian';
    expect(keySet(legalMoves(startPosition(v)))).toEqual(
      keysOf(v, [['a3', 'b4'], ['c3', 'b4'], ['c3', 'd4'], ['e3', 'd4'], ['e3', 'f4'], ['g3', 'f4'], ['g3', 'h4']]),
    );
  });

  it.each(VARIANTS)('%s: партия не окончена', (variant) => {
    expect(gameResult(startPosition(variant))).toBeNull();
  });
});

describe('простая: тихий ход только вперёд', () => {
  // Минспорт 6.1.4.3; FMJD 3.4 (02 §1.2, 03 §1.2): простая ходит только вперёд на соседнее поле по диагонали.
  it('белая простая d4 → c5, e5', () => {
    const pos = build('russian', 'white', { w: ['d4'], b: ['h8'] });
    expect(keySet(legalMoves(pos))).toEqual(keysOf('russian', [['d4', 'c5'], ['d4', 'e5']]));
  });
  it('чёрная простая d4 → c3, e3', () => {
    const pos = build('russian', 'black', { b: ['d4'], w: ['a1'] });
    expect(keySet(legalMoves(pos))).toEqual(keysOf('russian', [['d4', 'c3'], ['d4', 'e3']]));
  });
});

describe('взятие обязательно', () => {
  // Минспорт 6.1.5.3; FMJD 4.2 (03 §1.3): взятие обязательно, тихие ходы при этом запрещены.
  it.each([
    ['russian', 'h8'],
    ['international', 'j10'],
  ] as const)('%s: из c3 бьём d4, тихий ход a1-b2 не предлагается', (variant, far) => {
    const pos = build(variant, 'white', { w: ['c3', 'a1'], b: ['d4', far] });
    expect(keySet(legalMoves(pos))).toEqual(keysOf(variant, [['c3', 'e5', ['d4']]]));
  });
});

describe('простая бьёт назад (05 §3.2 позиция a)', () => {
  // Минспорт 6.1.5.3 «как вперёд, так и назад»; FMJD 4.1 «both forwards and backwards».
  it('russian: d4:b2 [c3]', () => {
    const pos = build('russian', 'white', { w: ['d4'], b: ['c3', 'h8'] });
    const moves = legalMoves(pos);
    expect(keySet(moves)).toEqual(keysOf('russian', [['d4', 'b2', ['c3']]]));
    expect(moves[0]!.path).toEqual(sqs('russian', ['b2']));
    expect(moves[0]!.promotes).toBe(false);
  });
  it('international: 28x37 = e5:c3 [d4]', () => {
    const pos = build('international', 'white', { w: ['e5'], b: ['d4', 'j10'] });
    expect(keySet(legalMoves(pos))).toEqual(keysOf('international', [['e5', 'c3', ['d4']]]));
  });
});

describe('дальнобойная дамка', () => {
  // 05 §3.2 b1; Минспорт 6.1.4.5, FMJD 3.9: дамка ходит на любое свободное поле диагонали.
  it.each([
    ['russian', 'a7', ['b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8']],
    ['international', 'a9', ['b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8', 'i9', 'j10']],
  ] as const)('%s (b1): дамка a1 доходит до конца большой дороги', (variant, black, targets) => {
    const pos = build(variant, 'white', { wk: ['a1'], b: [black] });
    expect(keySet(legalMoves(pos))).toEqual(keysOf(variant, targets.map((t) => ['a1', t] as [string, string])));
  });

  // Четыре направления: 8×8 из d4 = 4+3+3+3 = 13; 10×10 из e5 = 5+4+4+4 = 17.
  it.each([
    ['russian', 'd4', 'h2', 13],
    ['international', 'e5', 'j2', 17],
  ] as const)('%s: дамка в центре ходит во все 4 стороны (%s → %i ходов)', (variant, from, black, count) => {
    const pos = build(variant, 'white', { wk: [from], b: [black] });
    const moves = legalMoves(pos);
    expect(moves).toHaveLength(count);
    expect(moves.every((m: Move) => m.from === sq(variant, from) && m.captured.length === 0)).toBe(true);
  });

  it('своя шашка на диагонали ограничивает ход дамки', () => {
    const pos = build('russian', 'white', { wk: ['a1'], w: ['d4'], b: ['h8'] });
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf('russian', [['a1', 'b2'], ['a1', 'c3'], ['d4', 'c5'], ['d4', 'e5']]),
    );
  });

  // 05 §3.2 b2; Минспорт 6.1.5.6, FMJD 4.3/4.6: взятие издалека, после взятой — любое свободное поле.
  it.each([
    ['russian', 'a7', ['e5', 'f6', 'g7', 'h8']],
    ['international', 'a9', ['e5', 'f6', 'g7', 'h8', 'i9', 'j10']],
  ] as const)('%s (b2): дамка a1 бьёт d4 издалека, выбор поля остановки', (variant, black, lands) => {
    const pos = build(variant, 'white', { wk: ['a1'], b: ['d4', black] });
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf(variant, lands.map((t) => ['a1', t, ['d4']] as [string, string, string[]])),
    );
  });
});

describe('большинство (international) и свободный выбор (russian), 05 §3.2 c', () => {
  const setup = { w: ['e3'], b: ['d4', 'f4', 'f6'] };
  it('russian: оба взятия — e3:c5 [d4] и e3:g5:e7 [f4,f6] (Минспорт 6.1.5.14)', () => {
    const pos = build('russian', 'white', setup);
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf('russian', [['e3', 'c5', ['d4']], ['e3', 'e7', ['f4', 'f6']]]),
    );
  });
  it('international: только e3:g5:e7 [f4,f6] (FMJD 4.13)', () => {
    const pos = build('international', 'white', setup);
    expect(keySet(legalMoves(pos))).toEqual(keysOf('international', [['e3', 'e7', ['f4', 'f6']]]));
  });
  it('international: дамка соперника считается одной фигурой (FMJD 4.13)', () => {
    // Взять одну дамку d4 или две простые f4,f6 — обязательно две простые.
    const pos = build('international', 'white', { w: ['e3'], bk: ['d4'], b: ['f4', 'f6'] });
    expect(keySet(legalMoves(pos))).toEqual(keysOf('international', [['e3', 'e7', ['f4', 'f6']]]));
  });
  it('russian: та же позиция с дамкой — выбор остаётся (Минспорт 6.1.5.14 «вне зависимости от качества»)', () => {
    const pos = build('russian', 'white', { w: ['e3'], bk: ['d4'], b: ['f4', 'f6'] });
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf('russian', [['e3', 'c5', ['d4']], ['e3', 'e7', ['f4', 'f6']]]),
    );
  });
});

describe('превращение во время взятия, 05 §3.2 d', () => {
  it('russian: b6:d8 становится дамкой и бьёт f6 дальнобойно — g5 или h4 (Минспорт 6.1.5.15)', () => {
    const pos = build('russian', 'white', { w: ['b6'], b: ['c7', 'f6', 'h8'] });
    const moves = legalMoves(pos);
    expect(keySet(moves)).toEqual(keysOf('russian', [['b6', 'g5', ['c7', 'f6']], ['b6', 'h4', ['c7', 'f6']]]));
    expect(moves.every((m: Move) => m.promotes)).toBe(true);
    const g5 = moveTo(pos, 'g5');
    expect(g5.path).toEqual(sqs('russian', ['d8', 'g5']));
    expect(g5.captured).toEqual(sqs('russian', ['c7', 'f6']));
    expect(applyMove(pos, g5).pieces.get(sq('russian', 'g5'))).toEqual({ color: 'white', king: true });
  });

  it('international: b8:d10:f8 остаётся простой (FMJD 4.15)', () => {
    const pos = build('international', 'white', { w: ['b8'], b: ['c9', 'e9', 'j10'] });
    const moves = legalMoves(pos);
    expect(keySet(moves)).toEqual(keysOf('international', [['b8', 'f8', ['c9', 'e9']]]));
    expect(moves[0]!.promotes).toBe(false);
    expect(moves[0]!.path).toEqual(sqs('international', ['d10', 'f8']));
    const after = applyMove(pos, moves[0]!);
    expect(after.pieces.get(sq('international', 'f8'))).toEqual({ color: 'white', king: false });
  });

  it('international: взятие, закончившееся на последнем ряду, превращает (FMJD 4.15, обратный случай)', () => {
    const pos = build('international', 'white', { w: ['b8'], b: ['c9', 'j2'] });
    const m = moveTo(pos, 'd10');
    expect(canon(m)).toBe(key('international', 'b8', 'd10', ['c9']));
    expect(m.promotes).toBe(true);
    expect(applyMove(pos, m).pieces.get(sq('international', 'd10'))).toEqual({ color: 'white', king: true });
  });
});

describe('турецкий удар: взятые блокируют и снимаются в конце (05 §3.2 e1, e2 — сокращённые реконструкции)', () => {
  // Минспорт 6.1.5.9/6.1.5.12/6.1.5.17; FMJD 4.8/4.11. Оговорка 05 §3.2: рисунков нет, позиции синтетические.
  const e1 = { bk: ['a5'], w: ['c3', 'f2', 'f4', 'd4'] };

  it('russian e1: 6 ходов (строго), d4 не берётся — мешает «мёртвая» c3', () => {
    const pos = build('russian', 'black', e1);
    const moves = legalMoves(pos);
    expect(keySet(moves)).toEqual(
      keysOf('russian', [
        ...['e5', 'd6', 'c7', 'b8'].map((t) => ['a5', t, ['c3', 'f2', 'f4']] as [string, string, string[]]),
        ['a5', 'g5', ['c3', 'f4']],
        ['a5', 'h6', ['c3', 'f4']],
      ]),
    );
    expect(moves.some((m: Move) => m.captured.includes(sq('russian', 'd4')))).toBe(false);
  });

  it('international e1: 5 ходов по 3 фигуры до a9, без d4', () => {
    const pos = build('international', 'black', e1);
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf(
        'international',
        ['e5', 'd6', 'c7', 'b8', 'a9'].map((t) => ['a5', t, ['c3', 'f2', 'f4']] as [string, string, string[]]),
      ),
    );
  });

  const e2 = (): Position => build('russian', 'black', { b: ['a5'], w: ['b4', 'd2', 'f2', 'f4', 'd4'] });
  const five = ['b4', 'd2', 'd4', 'f2', 'f4'];

  it('russian e2: 3 хода, все берут 5 фигур, конец c3/b2/a1, превращение', () => {
    const moves = legalMoves(e2());
    expect(keySet(moves)).toEqual(keysOf('russian', ['c3', 'b2', 'a1'].map((t) => ['a5', t, five] as [string, string, string[]])));
    expect(moves.every((m: Move) => m.promotes)).toBe(true);
  });

  it('russian e2: 4 пути (на c3 — двумя маршрутами), порядок полей и взятых', () => {
    const seqs = legalSequences(e2());
    expect(seqs).toHaveLength(4);
    const paths = seqs.map((s: Move) => s.path.join(',')).sort();
    expect(paths).toEqual(
      [
        sqs('russian', ['c3', 'e1', 'g3', 'e5', 'a1']),
        sqs('russian', ['c3', 'e1', 'g3', 'e5', 'b2']),
        sqs('russian', ['c3', 'e1', 'g3', 'e5', 'c3']),
        sqs('russian', ['c3', 'e5', 'g3', 'e1', 'c3']),
      ].map((p) => p.join(',')).sort(),
    );
    const toA1 = seqs.find((s: Move) => s.to === sq('russian', 'a1'))!;
    expect(toA1.captured).toEqual(sqs('russian', ['b4', 'd2', 'f2', 'f4', 'd4']));
  });

  it('russian e2: после хода снимаются все 5 белых, чёрная дамка на c3', () => {
    const after = applyMove(e2(), moveTo(e2(), 'c3'));
    expect([...after.pieces.entries()]).toEqual([[sq('russian', 'c3'), { color: 'black', king: true }]]);
    expect(after.turn).toBe('white');
  });
});

describe('строгая остановка дамки (05 §1.3)', () => {
  const setup = { wk: ['a1'], b: ['c3', 'f4'] };
  it('russian: после c3 дамка обязана встать на e5 (оттуда бой продолжается) — итог g3 или h2', () => {
    const pos = build('russian', 'white', setup);
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf('russian', [['a1', 'g3', ['c3', 'f4']], ['a1', 'h2', ['c3', 'f4']]]),
    );
  });
  it('international: то же, последнее взятие — любое поле за f4: g3, h2, i1 (FMJD 4.6, 4.13)', () => {
    const pos = build('international', 'white', setup);
    expect(keySet(legalMoves(pos))).toEqual(
      keysOf('international', [['a1', 'g3', ['c3', 'f4']], ['a1', 'h2', ['c3', 'f4']], ['a1', 'i1', ['c3', 'f4']]]),
    );
  });
});

describe('legalSequences и схлопывание в legalMoves', () => {
  // Круговое взятие простой d2 через c3,c5,e5,e3 в обе стороны: FMJD 4.8 / Минспорт 6.1.5.9 разрешают
  // проходить пустое поле (и исходное) повторно; ход = (откуда, куда, множество взятых), 05 §3.1.
  const loop = (v: Variant): Position => build(v, 'white', { w: ['d2'], b: ['c3', 'c5', 'e3', 'e5'] });

  it.each(VARIANTS)('%s: два пути, один ход d2:d2', (variant) => {
    expect(legalSequences(loop(variant))).toHaveLength(2);
    const moves = legalMoves(loop(variant));
    expect(keySet(moves)).toEqual(keysOf(variant, [['d2', 'd2', ['c3', 'c5', 'e3', 'e5']]]));
    const after = applyMove(loop(variant), moves[0]!);
    expect([...after.pieces.entries()]).toEqual([[sq(variant, 'd2'), { color: 'white', king: false }]]);
  });

  it.each(VARIANTS)('%s: множества ключей legalSequences и legalMoves совпадают', (variant) => {
    const positions = [
      loop(variant),
      build(variant, 'black', { bk: ['a5'], w: ['c3', 'f2', 'f4', 'd4'] }),
      build(variant, 'white', { w: ['e3'], b: ['d4', 'f4', 'f6'] }),
      startPosition(variant),
    ];
    for (const pos of positions) {
      expect(keySet(legalSequences(pos))).toEqual(keySet(legalMoves(pos)));
    }
  });
});

describe('moveKey', () => {
  it('тихий ход: `${from}-${to}` (CONTRACT)', () => {
    const m = legalMoves(startPosition('russian')).find(
      (x: Move) => x.from === sq('russian', 'c3') && x.to === sq('russian', 'd4'),
    )!;
    expect(moveKey(m)).toBe(`${sq('russian', 'c3')}-${sq('russian', 'd4')}`);
  });
  it('два пути с одним множеством взятых дают один ключ', () => {
    const seqs = legalSequences(build('russian', 'white', { w: ['d2'], b: ['c3', 'c5', 'e3', 'e5'] }));
    expect(new Set(seqs.map(moveKey)).size).toBe(1);
    expect(moveKey(seqs[0]!).startsWith(`${sq('russian', 'd2')}x${sq('russian', 'd2')}`)).toBe(true);
  });
  it('разные множества взятых — разные ключи', () => {
    const moves = legalMoves(build('russian', 'black', { bk: ['a5'], w: ['c3', 'f2', 'f4', 'd4'] }));
    expect(new Set(moves.map(moveKey)).size).toBe(moves.length);
  });
});

describe('applyMove', () => {
  it.each(VARIANTS)('%s: не меняет исходную позицию, меняет сторону хода', (variant) => {
    const pos = startPosition(variant);
    const before = snapshot(pos);
    const m = legalMoves(pos)[0]!;
    const next = applyMove(pos, m);
    expect(snapshot(pos)).toBe(before);
    expect(next).not.toBe(pos);
    expect(next.turn).toBe('black');
    expect(next.pieces.has(m.from)).toBe(false);
    expect(next.pieces.get(m.to)).toEqual({ color: 'white', king: false });
    expect(next.pieces.size).toBe(pos.pieces.size);
    expect(legalMoves(next).every((x: Move) => next.pieces.get(x.from)?.color === 'black')).toBe(true);
  });

  it('взятие не меняет исходную позицию (e1)', () => {
    const pos = build('russian', 'black', { bk: ['a5'], w: ['c3', 'f2', 'f4', 'd4'] });
    const before = snapshot(pos);
    const next = applyMove(pos, moveTo(pos, 'b8'));
    expect(snapshot(pos)).toBe(before);
    expect(piecesOf(next, 'white')).toEqual([sq('russian', 'd4')]);
    expect(next.pieces.get(sq('russian', 'b8'))).toEqual({ color: 'black', king: true });
  });

  // Превращение обычным ходом на последний ряд: Минспорт 6.1.4.4; FMJD 3.5 «reaches and stops» (02 §1.2, 03 §1.2).
  it.each([
    ['russian', 'white', { w: ['a7'], b: ['h2'] }, 'b8'],
    ['international', 'white', { w: ['a9'], b: ['j2'] }, 'b10'],
    ['russian', 'black', { b: ['b2'], w: ['h8'] }, 'a1'],
  ] as const)('%s: простая %s, дошедшая до последнего ряда, становится дамкой', (variant, turn, setup, to) => {
    const pos = build(variant, turn, setup);
    const m = moveTo(pos, to);
    expect(m.promotes).toBe(true);
    expect(m.path).toEqual([sq(variant, to)]);
    expect(m.captured).toEqual([]);
    expect(applyMove(pos, m).pieces.get(sq(variant, to))).toEqual({ color: turn, king: true });
  });
});

// Минспорт 6.1.7 (нет шашек / все заперты); FMJD Annex 1 7.2.2–7.2.3 (has the move but cannot move / no pieces left).
describe('gameResult', () => {
  it.each(VARIANTS)('%s: у стороны хода нет ходов — она проиграла', (variant) => {
    // Белая a1 заперта: b2 занята, за ней c3 тоже занята — ни хода, ни взятия.
    const pos = build(variant, 'white', { w: ['a1'], b: ['b2', 'c3'] });
    expect(legalMoves(pos)).toEqual([]);
    expect(gameResult(pos)).toBe('black');
  });
  it.each(VARIANTS)('%s: у стороны хода нет фигур — она проиграла', (variant) => {
    const pos = build(variant, 'black', { w: ['c3'] });
    expect(gameResult(pos)).toBe('white');
  });
  it('после e2 у белых не осталось фигур — победа чёрных', () => {
    const pos = build('russian', 'black', { b: ['a5'], w: ['b4', 'd2', 'f2', 'f4', 'd4'] });
    expect(gameResult(applyMove(pos, moveTo(pos, 'a1')))).toBe('black');
  });
  it('есть ход — партия идёт', () => {
    expect(gameResult(build('russian', 'white', { w: ['d4'], b: ['h8'] }))).toBeNull();
  });
});
