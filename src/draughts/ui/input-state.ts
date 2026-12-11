/**
 * Состояние пошагового ввода хода на доске (чистые функции, без Vue).
 * Доска работает с алгебраическими клетками ('c3'), ядро — с номерами полей.
 */
import { explainIllegal, inputComplete, inputGhosts, inputResolve, legalSequences } from '../index';
import { algToSquare, squareToAlg } from '../notation';
import type { IllegalReason, Move, Position } from '../types';

/** Начатое взятие: фигура с from уже прошла поля path (но ход ещё не закончен). */
export interface PartialInput {
  readonly from: number;
  readonly path: readonly number[];
}

export type StepResult =
  | { readonly kind: 'done'; readonly move: Move }
  | { readonly kind: 'partial'; readonly input: PartialInput }
  | { readonly kind: 'rejected'; readonly reason: IllegalReason | 'ambiguous' | null };

function last(input: PartialInput): number {
  return input.path[input.path.length - 1] ?? input.from;
}

function pieceCode(color: 'white' | 'black', king: boolean): string {
  const c = color === 'white' ? 'w' : 'b';
  return king ? c.toUpperCase() : c;
}

/** Фигуры для отрисовки: при начатом взятии шашка стоит на последнем поле пути, взятые — на месте. */
export function boardPieces(pos: Position, input: PartialInput | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [n, p] of pos.pieces) {
    if (input && n === input.from) continue;
    out[squareToAlg(pos.variant, n)] = pieceCode(p.color, p.king);
  }
  if (input) {
    const p = pos.pieces.get(input.from);
    if (p) out[squareToAlg(pos.variant, last(input))] = pieceCode(p.color, p.king);
  }
  return out;
}

/** «Призраки» — взятые на пройденном отрезке шашки (алгебраически). */
export function ghostSquares(pos: Position, input: PartialInput | null): string[] {
  if (!input) return [];
  return inputGhosts(pos, input.from, input.path).map((n) => squareToAlg(pos.variant, n));
}

/** Куда можно тапнуть следующим, если выбрана клетка square. */
export function targetsFor(pos: Position, input: PartialInput | null, square: string): string[] {
  const n = algToSquare(pos.variant, square);
  if (input && n !== last(input)) return [];
  const from = input ? input.from : n;
  const path = input ? input.path : [];
  const candidates = new Set<number>();
  for (const m of legalSequences(pos)) {
    if (m.from !== from || !path.every((s, i) => m.path[i] === s)) continue;
    for (const s of m.path.slice(path.length)) candidates.add(s);
  }
  return [...candidates]
    .filter((s) => inputResolve(pos, from, path, s) !== null)
    .map((s) => squareToAlg(pos.variant, s));
}

/** Тап по полю to после выбора from (или продолжение начатого взятия). */
export function step(pos: Position, input: PartialInput | null, fromSq: string, toSq: string): StepResult {
  const from = input ? input.from : algToSquare(pos.variant, fromSq);
  const path = input ? input.path : [];
  const to = algToSquare(pos.variant, toSq);
  const next = inputResolve(pos, from, path, to);
  if (!next) {
    const reason = input ? null : explainIllegal(pos, from, to);
    return { kind: 'rejected', reason: reason ?? 'ambiguous' };
  }
  const move = inputComplete(pos, from, next);
  return move ? { kind: 'done', move } : { kind: 'partial', input: { from, path: next } };
}

/** Объяснение для тапа без хода: по фигуре без ходов или по недоступной клетке. */
export function rejectReason(pos: Position, square: string, selected: string | null): IllegalReason | null {
  const target = algToSquare(pos.variant, square);
  const from = selected ? algToSquare(pos.variant, selected) : target;
  const reason = explainIllegal(pos, from, target);
  // Тап по пустой клетке без выбора — не ошибка
  return !selected && !pos.pieces.has(target) ? null : reason;
}

export function currentSquare(pos: Position, input: PartialInput | null): string | null {
  return input ? squareToAlg(pos.variant, last(input)) : null;
}
