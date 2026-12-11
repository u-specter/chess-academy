// @vitest-environment node
// Свойства пошагового ввода и записи на случайных позициях (ревью M2, находки 1 и 2).
// Генератор «плотных» позиций — как в прогоне ревью (сид 777): больше фигур и дамок,
// чем в random-position.ts, поэтому чаще встречаются ходы с одинаковыми началом и концом.
// Ожидания выводятся из самих legalSequences (проверенных fuzz.test.ts против оракулов), а не задаются руками.
import { describe, expect, it } from 'vitest';
import {
  explainIllegal,
  inputComplete,
  inputResolve,
  legalMoves,
  legalSequences,
  moveKey,
  moveToText,
} from '../../src/draughts';
import type { CaptureSequence, Piece, Position, Variant } from '../../src/draughts/types';
import { squareCount } from './geometry';
import { harnessFen, isManOnPromotionRank, makePosition } from './position';
import { mulberry32, type Rng } from './random-position';
import { VARIANTS } from './oracles';

const SEED = 777;
const COUNT = process.env.FUZZ_FULL === '1' ? 3000 : 600;
const KING_P = 0.3;
const MAX_REPORTED = 5;
const BASE: Readonly<Record<Variant, number>> = { russian: 6, international: 10 };
const EXTRA: Readonly<Record<Variant, number>> = { russian: 18, international: 30 };

function dense(variant: Variant, rnd: Rng): Position {
  for (;;) {
    const total = BASE[variant] + Math.floor(rnd() * EXTRA[variant]);
    const m = new Map<number, Piece>();
    for (let i = 0; i < total; i++) {
      const square = 1 + Math.floor(rnd() * squareCount(variant));
      const piece: Piece = { color: rnd() < 0.5 ? 'white' : 'black', king: rnd() < KING_P };
      if (m.has(square) || isManOnPromotionRank(variant, square, piece)) continue;
      m.set(square, piece);
    }
    const colors = new Set([...m.values()].map((p) => p.color));
    if (colors.size === 2) return makePosition(variant, rnd() < 0.5 ? 'white' : 'black', m);
  }
}

function positions(variant: Variant): Position[] {
  const rnd = mulberry32(SEED);
  return Array.from({ length: COUNT }, () => dense(variant, rnd));
}

const isPrefix = (p: readonly number[], of: readonly number[]): boolean => p.every((n, i) => of[i] === n);

type Seq = CaptureSequence;

/** Ожидаемое достраивание по тексту CONTRACT: ближайшая цель — [to]; иначе общий для всех маршрутов префикс до to. */
function expectedResolve(seqs: readonly Seq[], from: number, to: number): number[] | null {
  const own = seqs.filter((x) => x.from === from);
  if (own.some((x) => x.path[0] === to)) return [to];
  const prefixes = new Set(
    own.filter((x) => x.path.includes(to)).map((x) => x.path.slice(0, x.path.indexOf(to) + 1).join(',')),
  );
  return prefixes.size === 1 ? [...prefixes][0]!.split(',').map(Number) : null;
}

/** Нарушения свойств ввода для одного легального пути. */
function inputViolations(pos: Position, seqs: readonly Seq[], s: Seq): string[] {
  const out: string[] = [];
  const at = `${harnessFen(pos)} ${moveKey(s)}`;
  for (const to of s.path) {
    if (explainIllegal(pos, s.from, to) !== null) out.push(`explain ≠ null: ${at} поле ${to}`);
    const got = inputResolve(pos, s.from, [], to);
    const exp = expectedResolve(seqs, s.from, to);
    if (String(got) !== String(exp)) out.push(`resolve ${to}: ${at} ждали ${exp}, получили ${got}`);
    if (got && !seqs.some((x) => x.from === s.from && isPrefix(got, x.path))) out.push(`resolve не префикс: ${at}`);
  }
  const fin = inputResolve(pos, s.from, [], s.to);
  const done = fin && fin.length === s.path.length ? inputComplete(pos, s.from, fin) : null;
  if (fin && fin.length === s.path.length && (!done || moveKey(done) !== moveKey(s))) {
    out.push(`тап по концу не завершил ход: ${at}`);
  }
  return out;
}

describe('ввод: каждое поле маршрута — не ошибка, достраивание — префикс легального пути', () => {
  for (const variant of VARIANTS) {
    it(`${variant}: ${COUNT} плотных позиций, сид ${SEED}`, { timeout: 600_000 }, () => {
      const out: string[] = [];
      for (const pos of positions(variant)) {
        const seqs = legalSequences(pos);
        seqs.forEach((s) => out.push(...inputViolations(pos, seqs, s)));
        if (out.length >= MAX_REPORTED) break;
      }
      expect(out.slice(0, MAX_REPORTED)).toEqual([]);
    });
  }
});

/** legal = legalSequences (CONTRACT допускает): одинаковый numeric-текст — только у одного и того же хода. */
function sequenceTextClashes(pos: Position): string[] {
  const seqs = legalSequences(pos);
  const byText = new Map<string, string>();
  const out: string[] = [];
  for (const m of seqs) {
    const text = moveToText(pos.variant, m, 'numeric', seqs);
    const seen = byText.get(text);
    if (seen !== undefined && seen !== moveKey(m)) out.push(`sequences: ${harnessFen(pos)} ${text}: ${seen} и ${moveKey(m)}`);
    byText.set(text, moveKey(m));
  }
  return out;
}

describe('запись: со списком легальных ходов разные ходы дают разный текст', () => {
  for (const variant of VARIANTS) {
    it(`${variant}: numeric и algebraic, ${COUNT} плотных позиций`, { timeout: 600_000 }, () => {
      const out: string[] = [];
      let ambiguous = 0;
      for (const pos of positions(variant)) {
        const legal = legalMoves(pos);
        const plain = new Set(legal.map((m) => moveToText(variant, m, 'numeric')));
        if (plain.size < legal.length) ambiguous += 1;
        for (const style of ['numeric', 'algebraic'] as const) {
          const texts = legal.map((m) => moveToText(variant, m, style, legal));
          if (new Set(texts).size < texts.length) out.push(`${style}: ${harnessFen(pos)} ${texts.join(' ')}`);
        }
        out.push(...sequenceTextClashes(pos));
        if (out.length >= MAX_REPORTED) break;
      }
      expect(out.slice(0, MAX_REPORTED)).toEqual([]);
      // Предусловие: генератор действительно даёт неоднозначные пары (иначе тест ничего не проверяет).
      expect(ambiguous).toBeGreaterThan(0);
    });
  }
});
