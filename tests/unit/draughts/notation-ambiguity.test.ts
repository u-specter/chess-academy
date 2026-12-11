/**
 * Числовая запись при неоднозначном взятии (ревью M2, находка 1).
 * FMJD 8.2: пишутся только начало и конец ('28x37'). Но если у двух разных легальных ходов
 * одинаковые начало и конец, такая запись неоднозначна. Минспорт 6.1.6 (research/02 §1.5):
 * «при неоднозначном бое записываются все поля поворота» — поэтому при переданном списке
 * легальных ходов неоднозначное взятие пишется со всеми полями приземления: '6x15x8'.
 */
import { describe, expect, it } from 'vitest';
import { legalMoves, moveKey, moveToText, parseFen } from '../../../src/draughts';
import type { Move, Position, Variant } from '../../../src/draughts/types';
import { build, canon, key, sqs } from './helpers';

function find(moves: readonly Move[], k: string): Move {
  const m = moves.find((x) => canon(x) === k);
  if (!m) throw new Error(`нет хода ${k}`);
  return m;
}

/** Текст хода с учётом списка легальных ходов. */
function texts(pos: Position, style: 'numeric' | 'algebraic' | 'official'): string[] {
  const legal = legalMoves(pos);
  return legal.map((m) => moveToText(pos.variant, m, style, legal));
}

describe('russian: два разных взятия c7→g7 (6x8)', () => {
  // Чёрные: простые c7, c5, дамка a3; белые: d6, f6, f4, d2, f2 (= FEN 'B:W10,11,19,26,27:B6,14,K21').
  // c7:e5:g7 бьёт d6, f6 — дальше бить нечего (Минспорт 6.1.5.1, 6.1.5.5).
  // c7:e5:g3:e1 — на e1 простая стала дамкой и продолжает бой (6.1.5.15): :c3 (d2), :g7 (f6).
  // Выбор любого взятия (6.1.5.14), поэтому оба хода легальны и оба кончаются на g7.
  const v: Variant = 'russian';
  const pos = build(v, 'black', { b: ['c7', 'c5'], bk: ['a3'], w: ['d6', 'f6', 'f4', 'd2', 'f2'] });
  const legal = legalMoves(pos);
  const short = find(legal, key(v, 'c7', 'g7', ['d6', 'f6']));
  const long = find(legal, key(v, 'c7', 'g7', ['d6', 'f6', 'f4', 'f2', 'd2']));

  it('позиция та же, что FEN из ревью', () => {
    expect(legal.map(moveKey).sort()).toEqual(legalMoves(parseFen(v, 'B:W10,11,19,26,27:B6,14,K21')).map(moveKey).sort());
  });

  it('без списка легальных ходов — как раньше, только начало и конец (FMJD 8.2)', () => {
    expect(moveToText(v, short, 'numeric')).toBe('6x8');
    expect(moveToText(v, long, 'numeric')).toBe('6x8');
  });

  it('со списком — все поля приземления (Минспорт 6.1.6, research/02 §1.5)', () => {
    expect(moveToText(v, short, 'numeric', legal)).toBe(sqs(v, ['c7', 'e5', 'g7']).join('x'));
    expect(moveToText(v, long, 'numeric', legal)).toBe(sqs(v, ['c7', 'e5', 'g3', 'e1', 'c3', 'g7']).join('x'));
  });

  it('однозначные взятия остаются короткими: c7→h8 = 6x4', () => {
    const toH8 = find(legal, key(v, 'c7', 'h8', ['d6', 'f6', 'f4', 'f2', 'd2']));
    expect(moveToText(v, toH8, 'numeric', legal)).toBe('6x4');
  });

  it('буквенно-цифровая запись не меняется от списка (в ней и так все поля)', () => {
    expect(moveToText(v, short, 'algebraic', legal)).toBe('c7:e5:g7');
    expect(moveToText(v, short, 'official', legal)).toBe(moveToText(v, short, 'official'));
  });

  it('все тексты различны', () => {
    const t = texts(pos, 'numeric');
    expect(new Set(t).size).toBe(t.length);
  });
});

describe('international: позиции из ревью (тексты различны, однозначные — короткие)', () => {
  it.each([
    'B:WK1,14,16,22,27,38,39,K40,41,47:BK4,5,10,K19,K25,30,31,K35',
    'W:W7,K10,K21,27,K29,38,K48,K49,50:B16,17,K18,20,K24,28,39,K42,K46',
  ])('%s', (fen) => {
    const pos = parseFen('international', fen);
    const legal = legalMoves(pos);
    const plain = legal.map((m) => moveToText('international', m, 'numeric'));
    // Предусловие: без списка есть совпадения — именно это и нашло ревью.
    expect(new Set(plain).size).toBeLessThan(plain.length);
    const full = texts(pos, 'official');
    expect(new Set(full).size).toBe(full.length);
    legal.forEach((m, i) => {
      const twins = legal.filter((x) => x.from === m.from && x.to === m.to);
      if (twins.length === 1) expect(full[i]).toBe(plain[i]);
      else expect(full[i]).toBe([m.from, ...m.path].join('x'));
    });
  });
});
