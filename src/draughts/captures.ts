/**
 * Поиск всех путей взятия (без правила большинства).
 *
 * Правила (research/05 §1; Минспорт 2022 раздел 6.1; FMJD Annex 1):
 * - простая бьёт вперёд и назад (6.1.5.3; FMJD 4.1); дамка — дальнобойно (6.1.5.6; FMJD 4.3, 4.6);
 * - взятые фигуры остаются на доске до конца хода и через них нельзя перепрыгнуть повторно
 *   («турецкий удар»: 6.1.5.9, 6.1.5.12, 6.1.5.17; FMJD 4.8, 4.11);
 * - бить нужно до конца: путь заканчивается, только когда продолжения нет;
 * - дамка останавливается строго: если с одного из полей за взятой можно бить дальше,
 *   остановиться можно только на таких полях (05 §1.3);
 * - russian: простая, дошедшая до последнего ряда во время взятия, сразу становится дамкой
 *   и продолжает бить как дамка (6.1.5.15); international: остаётся простой (FMJD 4.15).
 * Исходное поле бьющей фигуры считается пустым на всё время хода.
 */
import { isPromotionSquare, raysFrom } from './board';
import type { Color, Move, Piece, Position } from './types';

/** Неизменяемый контекст поиска для одной фигуры. */
interface Search {
  readonly pos: Position;
  readonly start: number;
  readonly color: Color;
}

/** Состояние пути: где фигура, дамка ли сейчас, поля приземления и взятые. */
interface Node {
  readonly at: number;
  readonly king: boolean;
  readonly path: readonly number[];
  readonly captured: readonly number[];
}

/** Один прыжок: взятая фигура и допустимые поля приземления за ней. */
interface Jump {
  readonly victim: number;
  readonly landings: readonly number[];
}

function occupant(s: Search, n: number): Piece | undefined {
  return n === s.start ? undefined : s.pos.pieces.get(n);
}

/** Прыжок по одному лучу: для дамки — после пустых полей, для простой — по соседнему полю. */
function jumpAlong(s: Search, ray: readonly number[], king: boolean, captured: readonly number[]): Jump | null {
  let i = 0;
  if (king) {
    while (i < ray.length && occupant(s, ray[i]!) === undefined) i += 1;
  }
  const victim = ray[i];
  if (victim === undefined) return null;
  const target = occupant(s, victim);
  if (!target || target.color === s.color || captured.includes(victim)) return null;
  const landings: number[] = [];
  for (let j = i + 1; j < ray.length && occupant(s, ray[j]!) === undefined; j += 1) {
    landings.push(ray[j]!);
    if (!king) break;
  }
  return landings.length > 0 ? { victim, landings } : null;
}

function jumpsFrom(s: Search, at: number, king: boolean, captured: readonly number[]): Jump[] {
  return raysFrom(s.pos.variant, at)
    .map((ray) => jumpAlong(s, ray, king, captured))
    .filter((j): j is Jump => j !== null);
}

/** Строгая остановка дамки: если с части полей бой продолжается — только они (05 §1.3). */
function strictLandings(s: Search, jump: Jump, captured: readonly number[]): readonly number[] {
  const taken = [...captured, jump.victim];
  const continuing = jump.landings.filter((l) => jumpsFrom(s, l, true, taken).length > 0);
  return continuing.length > 0 ? continuing : jump.landings;
}

function crowns(s: Search, node: Node, landing: number): boolean {
  return !node.king && s.pos.variant === 'russian' && isPromotionSquare(s.pos.variant, s.color, landing);
}

function finish(s: Search, node: Node, startKing: boolean): Move {
  const to = node.path[node.path.length - 1]!;
  const reachedLastRow =
    s.pos.variant === 'russian'
      ? node.path.some((n) => isPromotionSquare(s.pos.variant, s.color, n))
      : isPromotionSquare(s.pos.variant, s.color, to);
  return { from: s.start, to, path: node.path, captured: node.captured, promotes: !startKing && reachedLastRow };
}

/** Все законченные пути взятия, продолжающие node (бить нужно до конца). */
function extend(s: Search, node: Node, startKing: boolean): Move[] {
  const jumps = jumpsFrom(s, node.at, node.king, node.captured);
  if (jumps.length === 0) {
    return node.captured.length > 0 ? [finish(s, node, startKing)] : [];
  }
  return jumps.flatMap((jump) => {
    const landings = node.king ? strictLandings(s, jump, node.captured) : jump.landings;
    return landings.flatMap((landing) => {
      const next: Node = {
        at: landing,
        king: node.king || crowns(s, node, landing),
        path: [...node.path, landing],
        captured: [...node.captured, jump.victim],
      };
      return extend(s, next, startKing);
    });
  });
}

/** Все пути взятия фигурой с поля from (правило большинства не применяется). */
export function captureSequencesFrom(pos: Position, from: number): Move[] {
  const piece = pos.pieces.get(from);
  if (!piece) return [];
  const s: Search = { pos, start: from, color: piece.color };
  return extend(s, { at: from, king: piece.king, path: [], captured: [] }, piece.king);
}

/** Все пути взятия стороны, чей ход (без правила большинства). */
export function allCaptureSequences(pos: Position): Move[] {
  const own = [...pos.pieces.entries()].filter(([, p]) => p.color === pos.turn).map(([n]) => n);
  return own.flatMap((n) => captureSequencesFrom(pos, n));
}
