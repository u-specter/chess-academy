/**
 * Пакеты шашечных задач (src/puzzles/CONTRACT.md §C): каждая задача разбирается ядром, линия решения
 * легальна, решение однозначно. Проверка однозначности здесь написана заново (минимакс по полуходам),
 * независимо от генератора scripts/build-draughts-pack.ts.
 */
import { describe, expect, it } from 'vitest';
import { allCaptureSequences } from '../../../src/draughts/captures';
import { isPromotionSquare } from '../../../src/draughts/board';
import { applyMove, legalMoves, legalSequences, moveKey, moveToText, parseFen, toFen } from '../../../src/draughts/index';
import type { Move, Position, Variant } from '../../../src/draughts/types';
import { DRAUGHTS_MOTIFS } from '../../../src/puzzles/motifs-draughts';
import type { DraughtsPuzzle } from '../../../src/puzzles/types';

const FILES = import.meta.glob<readonly DraughtsPuzzle[]>(
  ['../../../src/puzzles/data/russian.json', '../../../src/puzzles/data/international.json'],
  { eager: true, import: 'default' },
);

function pack(variant: Variant): readonly DraughtsPuzzle[] {
  const data = FILES[`../../../src/puzzles/data/${variant}.json`];
  if (!data) throw new Error(`нет пакета ${variant}`);
  return data;
}

/** Горизонт цели комбинации: ход ученика, ответ, удар, ответ — 4 полухода. */
const HORIZON = 4;
const GOAL = 1;
const WIN = 99;
const GOAL_MOTIFS = new Set(['combination', 'sacrifice-double']);

function balance(pos: Position, side: Position['turn']): number {
  let n = 0;
  for (const p of pos.pieces.values()) n += p.color === side ? 1 : -1;
  return n;
}

/** Минимакс по числу фигур: ученик (side) выбирает лучшее, соперник — худшее для ученика. */
function value(pos: Position, side: Position['turn'], depth: number, base: number): number {
  const moves = legalMoves(pos);
  if (moves.length === 0) return pos.turn === side ? -WIN : WIN;
  if (depth === 0) return balance(pos, side) - base;
  const vals = moves.map((m) => value(applyMove(pos, m), side, depth - 1, base));
  return pos.turn === side ? Math.max(...vals) : Math.min(...vals);
}

/** Ход по записи, как его ищет runner: среди legalMoves ровно один с таким текстом. */
function findMove(pos: Position, text: string): Move {
  const found = legalMoves(pos).filter((m) => moveToText(pos.variant, m, 'algebraic') === text);
  expect(found, `ход ${text}`).toHaveLength(1);
  return found[0]!;
}

function pathCount(pos: Position, m: Move): number {
  return legalSequences(pos).filter((s) => moveKey(s) === moveKey(m)).length;
}

interface Ply {
  readonly pos: Position;
  readonly move: Move;
  readonly index: number;
}

function replay(p: DraughtsPuzzle): Ply[] {
  const plies: Ply[] = [];
  p.solution.reduce((pos, text, index) => {
    const move = findMove(pos, text);
    plies.push({ pos, move, index });
    return applyMove(pos, move);
  }, parseFen(p.game, p.fen));
  return plies;
}

/** Ход ученика однозначен: единственный легальный или единственный, достигающий цели (перебор). */
function expectStudentUnique(p: DraughtsPuzzle, start: Position, ply: Ply): void {
  const legal = legalMoves(ply.pos);
  if (legal.length === 1) return;
  expect(GOAL_MOTIFS.has(p.motif), `${p.id}: ход ${ply.index + 1} не единственный`).toBe(true);
  const base = balance(start, start.turn);
  const depth = HORIZON - ply.index - 1;
  const good = legal.filter((m) => value(applyMove(ply.pos, m), start.turn, depth, base) >= GOAL);
  expect(good.map(moveKey), `${p.id}: ход ${ply.index + 1}`).toEqual([moveKey(ply.move)]);
}

function expectKindShape(p: DraughtsPuzzle, start: Position, first: Move): void {
  const piece = start.pieces.get(first.from)!;
  switch (p.motif) {
    case 'must-capture':
      expect(first.captured).toHaveLength(1);
      break;
    case 'multi-capture':
      expect(first.captured.length).toBeGreaterThanOrEqual(2);
      break;
    case 'king-capture':
      expect(piece.king).toBe(true);
      break;
    case 'promotion-capture': {
      expect(p.game).toBe('russian');
      expect(first.promotes).toBe(true);
      // Превращение посреди взятия: на последний ряд встаёт промежуточное поле, а не только конечное.
      expect(first.path.slice(0, -1).some((n) => isPromotionSquare(p.game, start.turn, n))).toBe(true);
      break;
    }
    case 'majority': {
      expect(p.game).toBe('international');
      const smaller = allCaptureSequences(start).filter((s) => s.captured.length < first.captured.length);
      expect(smaller.length).toBeGreaterThan(0);
      break;
    }
    default:
      expect(GOAL_MOTIFS.has(p.motif)).toBe(true);
      expect(first.captured).toHaveLength(0);
      expect(p.solution).toHaveLength(3);
  }
}

function expectPlausible(start: Position): void {
  for (const [n, piece] of start.pieces) {
    if (!piece.king) expect(isPromotionSquare(start.variant, piece.color, n), `простая на поле ${n}`).toBe(false);
  }
  for (const color of ['white', 'black'] as const) {
    const count = [...start.pieces.values()].filter((x) => x.color === color).length;
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(10);
  }
}

describe.each(['russian', 'international'] as const)('пакет %s', (variant) => {
  const puzzles = pack(variant);

  it('первой идёт задача из макета: c3-b4 a5:c3 b2:d4:f6', () => {
    const first = puzzles[0]!;
    expect(first.id).toBe(`design:${variant}:1`);
    expect(first.source.kind).toBe('design');
    expect(first.solution).toEqual(['c3-b4', 'a5:c3', 'b2:d4:f6']);
    expect(first.motif).toBe('sacrifice-double');
  });

  it('есть упражнения каждого вида, id читаемые и уникальные', () => {
    const ids = puzzles.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of puzzles.slice(1)) {
      expect(p.id).toMatch(new RegExp(`^gen:${variant}:${p.motif}:\\d{3}$`));
      expect(p.source.kind).toBe('generated');
    }
    const kinds = new Set(puzzles.map((p) => p.motif));
    const special = variant === 'russian' ? 'promotion-capture' : 'majority';
    for (const k of ['must-capture', 'multi-capture', 'king-capture', 'combination', special]) {
      expect(kinds.has(k), k).toBe(true);
    }
  });

  it('поля задачи заполнены, мотив известен, рейтинг в шкале', () => {
    for (const p of puzzles) {
      expect(p.game).toBe(variant);
      expect(DRAUGHTS_MOTIFS[p.motif], p.id).toBeDefined();
      expect(p.task.length).toBeGreaterThan(10);
      expect(p.hint.length).toBeGreaterThan(10);
      expect(p.rating).toBeGreaterThanOrEqual(500);
      expect(p.rating).toBeLessThanOrEqual(1500);
      expect(p.solution.length % 2, `${p.id}: последний ход — ученика`).toBe(1);
    }
  });

  it('FEN разбирается, позиции правдоподобны, позиции не повторяются', () => {
    const fens = puzzles.map((p) => p.fen);
    expect(new Set(fens).size).toBe(fens.length);
    for (const p of puzzles) {
      const start = parseFen(variant, p.fen);
      expect(toFen(start)).toBe(p.fen);
      expectPlausible(start);
    }
  });

  it('решение легально и однозначно на каждом ходе', () => {
    for (const p of puzzles) {
      const start = parseFen(variant, p.fen);
      const plies = replay(p);
      expectKindShape(p, start, plies[0]!.move);
      for (const ply of plies) {
        expect(pathCount(ply.pos, ply.move), `${p.id}: один путь взятия`).toBe(1);
        if (ply.index % 2 === 1) expect(legalMoves(ply.pos), `${p.id}: ответ соперника вынужден`).toHaveLength(1);
        else expectStudentUnique(p, start, ply);
      }
    }
  });

  it('комбинации действительно выигрывают материал после ответа соперника', () => {
    for (const p of puzzles.filter((x) => GOAL_MOTIFS.has(x.motif))) {
      const start = parseFen(variant, p.fen);
      const base = balance(start, start.turn);
      const first = replay(p)[0]!.move;
      expect(value(applyMove(start, first), start.turn, HORIZON - 1, base), p.id).toBeGreaterThanOrEqual(GOAL);
    }
  });
});
