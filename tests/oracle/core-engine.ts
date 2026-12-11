// Наше ядро (src/draughts/index.ts) в виде MoveEngine для сравнения с оракулами.
// Импорт через пространство имён: пока ядро не реализовано, функций в модуле нет, и тест
// падает с понятным сообщением, а не ошибкой типов/сборки.
import * as core from '../../src/draughts/index';
import type { Move, Position } from '../../src/draughts/types';
import type { CanonMove } from './canon';
import { canonKey } from './canon';
import type { MoveEngine } from './engine';

/** Подмножество API из CONTRACT.md, нужное стенду. */
export interface CoreApi {
  startPosition(variant: Position['variant']): Position;
  legalMoves(pos: Position): Move[];
  applyMove(pos: Position, m: Move): Position;
  moveKey(m: Move): string;
}

const REQUIRED: readonly (keyof CoreApi)[] = ['startPosition', 'legalMoves', 'applyMove', 'moveKey'];

/** Отсутствующие функции ядра (пусто — ядро готово к сравнению). */
export function missingCoreFunctions(): string[] {
  const api = core as unknown as Partial<Record<keyof CoreApi, unknown>>;
  return REQUIRED.filter((name) => typeof api[name] !== 'function');
}

export function coreApi(): CoreApi {
  const missing = missingCoreFunctions();
  if (missing.length > 0) {
    throw new Error(`ядро шашек ещё не экспортирует из src/draughts/index.ts: ${missing.join(', ')}`);
  }
  return core as unknown as CoreApi;
}

/** Ход ядра + исходный Move (нужен applyMove). */
export interface CoreMove extends CanonMove {
  readonly move: Move;
  /** moveKey ядра — должен совпасть с canonKey стенда. */
  readonly key: string;
}

export function coreEngine(api: CoreApi): MoveEngine<CoreMove> {
  return {
    name: 'наше ядро',
    variants: ['russian', 'international'],
    moves: (pos) =>
      api.legalMoves(pos).map((m) => ({
        from: m.from,
        to: m.to,
        captured: m.captured,
        promotes: m.promotes,
        move: m,
        key: api.moveKey(m),
      })),
    apply: (pos, m) => api.applyMove(pos, m.move),
  };
}

/** Проверки контракта на одной позиции: moveKey = канон стенда, нет дублей по moveKey. */
export function contractViolations(moves: readonly CoreMove[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of moves) {
    const expected = canonKey(m);
    if (m.key !== expected) out.push(`moveKey ${m.key} ≠ ожидаемого ${expected}`);
    if (seen.has(m.key)) out.push(`дубль moveKey ${m.key}: legalMoves должен схлопывать пути`);
    seen.add(m.key);
  }
  return out;
}
