/**
 * Пошаговый ввод хода (CONTRACT «Пошаговый ввод»): тап по шашке, затем поля приземления по одному.
 * Всё строится на legalSequences: путь ввода — префикс одного из легальных путей.
 * Взятые фигуры («призраки») остаются на доске до конца хода (Минспорт 6.1.5.12; FMJD 4.11).
 */
import { captureSequencesFrom } from './captures';
import { legalSequences } from './movegen';
import type { IllegalReason, Move, Position } from './types';

function startsWith(path: readonly number[], prefix: readonly number[]): boolean {
  return prefix.length <= path.length && prefix.every((n, i) => path[i] === n);
}

/** Легальные пути фигуры from, продолжающие выбранный путь. */
function matching(pos: Position, from: number, path: readonly number[]): Move[] {
  return legalSequences(pos).filter((m) => m.from === from && startsWith(m.path, path));
}

/** Возможные следующие поля приземления. */
export function inputTargets(pos: Position, from: number, path: readonly number[]): number[] {
  const next = matching(pos, from, path)
    .filter((m) => m.path.length > path.length)
    .map((m) => m.path[path.length]!);
  return [...new Set(next)];
}

/** Поля фигур соперника, взятых на уже выбранном отрезке пути (в порядке взятия). */
export function inputGhosts(pos: Position, from: number, path: readonly number[]): number[] {
  const m = matching(pos, from, path).find((x) => x.captured.length > 0);
  return m ? m.captured.slice(0, path.length) : [];
}

/** Ход, если путь в точности совпадает с легальным путём (дальше бить нельзя), иначе null. */
export function inputComplete(pos: Position, from: number, path: readonly number[]): Move | null {
  if (path.length === 0) return null;
  return matching(pos, from, path).find((m) => m.path.length === path.length) ?? null;
}

/**
 * Тап по полю to после уже выбранного path: новый путь до to включительно или null.
 * Ближайшая цель (inputTargets) — [...path, to]. Иначе — если все легальные пути, проходящие
 * дальше через to, совпадают до to, путь достраивается до него; разные маршруты — null.
 */
export function inputResolve(
  pos: Position,
  from: number,
  path: readonly number[],
  to: number,
): number[] | null {
  if (inputTargets(pos, from, path).includes(to)) return [...path, to];
  const prefixes = new Map<string, number[]>();
  for (const m of matching(pos, from, path)) {
    const i = m.path.indexOf(to, path.length);
    if (i < 0) continue;
    const prefix = m.path.slice(0, i + 1);
    prefixes.set(prefix.join(','), prefix);
  }
  return prefixes.size === 1 ? [...prefixes.values()][0]! : null;
}

/** Лежит ли to на маршруте m из from: любое поле приземления (первое, промежуточное, конечное). */
function onRoute(m: Move, from: number, to: number): boolean {
  return m.from === from && m.path.includes(to);
}

/**
 * Почему ход from → to нельзя сделать; null — to лежит на маршруте легального хода
 * (поле приземления тихого хода или любое поле приземления взятия).
 */
export function explainIllegal(pos: Position, from: number, to: number): IllegalReason | null {
  const piece = pos.pieces.get(from);
  if (!piece || piece.color !== pos.turn) return 'not-your-piece';
  const legal = legalSequences(pos);
  if (legal.some((m) => onRoute(m, from, to))) return null;
  if (legal.some((m) => m.captured.length > 0)) {
    // Взятие этой фигурой существует, но отброшено правилом большинства (FMJD 4.13).
    const raw = captureSequencesFrom(pos, from);
    return raw.some((m) => onRoute(m, from, to)) ? 'majority' : 'must-capture';
  }
  return 'blocked';
}
