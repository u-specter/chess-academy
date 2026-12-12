/**
 * Перебор для шашек на ядре src/draughts (только Node: валидатор контента).
 * Negamax с альфа-бета отсечением, оценка — материал (простая 1, дамка 3) с точки зрения стороны,
 * чей ход. Нет ходов (или фигур) — проигрыш: −(WIN − ply). На глубине 0 позиция считается, только
 * если она тихая: пока у стороны, чей ход, есть взятие (бить обязательно), перебор продолжается,
 * но не дольше QUIESCENCE_CAP полуходов. Порядок ходов детерминирован: больше взятых — раньше,
 * затем по moveKey. Корень перебирается полным окном для каждого хода: точные оценки всех ходов
 * (аналог multipv) нужны для проверки «лучший» и «единственный».
 * Повторений и ничьих ядро не считает — глубина фиксирована, поэтому перебор конечен.
 */
import { applyMove, legalMoves, legalSequences, moveKey, moveToText } from '../../draughts';
import type { Color, Move, Position } from '../../draughts';

export const MAN_VALUE = 1;
export const KING_VALUE = 3;
/** Оценка выигрыша; выигрыш на полуходе ply стоит WIN − ply (быстрее — лучше). */
export const WIN = 1000;
/** Оценки по модулю больше WIN_THRESHOLD — выигрыш или проигрыш, а не материал. */
export const WIN_THRESHOLD = WIN - 200;
/** Сколько полуходов взятий разрешено продолжать после основной глубины. */
export const QUIESCENCE_CAP = 16;
/**
 * Бюджет узлов на один вызов поиска (детерминирован, в отличие от времени). Около 35 тыс. узлов/с:
 * 300 тыс. — порядка 10 с. Полная доска 10×10 на глубине 8 — около 70 тыс. узлов.
 */
export const DEFAULT_NODE_BUDGET = 300_000;

export interface SearchOptions {
  /** Предел узлов; превышен — SearchBudgetError. */
  readonly budget?: number;
}

/** Поиск прерван: превышен бюджет узлов. Валидатор ставит 'unverifiable'. */
export class SearchBudgetError extends Error {
  constructor(readonly budget: number) {
    super(`перебор превысил бюджет ${budget.toLocaleString('ru-RU')} узлов`);
    this.name = 'SearchBudgetError';
  }
}

export interface RootScore {
  readonly move: Move;
  /** Оценка с точки зрения стороны, чей ход в корне. */
  readonly score: number;
  /** Главная линия, начиная с move. */
  readonly pv: readonly Move[];
}

export interface SearchResult {
  /** Все ходы корня, от лучшего к худшему (при равенстве — по moveKey). */
  readonly scores: readonly RootScore[];
  /** Достигнутая глубина основного перебора (полуходов). */
  readonly depth: number;
  readonly nodes: number;
  /** true — где-то упёрлись в QUIESCENCE_CAP при незаконченных взятиях: оценка ненадёжна. */
  readonly truncated: boolean;
}

interface Stats {
  nodes: number;
  truncated: boolean;
  readonly budget: number;
}

function newStats(opts: SearchOptions): Stats {
  return { nodes: 0, truncated: false, budget: opts.budget ?? DEFAULT_NODE_BUDGET };
}

interface Scored {
  readonly score: number;
  readonly pv: readonly Move[];
}

/** Материал стороны color минус материал соперника. */
export function materialBalance(pos: Position, color: Color): number {
  let sum = 0;
  for (const p of pos.pieces.values()) {
    const value = p.king ? KING_VALUE : MAN_VALUE;
    sum += p.color === color ? value : -value;
  }
  return sum;
}

/** Ходы в детерминированном порядке: больше взятых — раньше, затем по moveKey. */
export function orderedMoves(pos: Position): Move[] {
  return [...legalMoves(pos)].sort((a, b) => {
    const byCaptures = b.captured.length - a.captured.length;
    if (byCaptures !== 0) return byCaptures;
    const ka = moveKey(a);
    const kb = moveKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

function negamax(pos: Position, depth: number, alpha: number, beta: number, ply: number, stats: Stats): Scored {
  stats.nodes += 1;
  if (stats.nodes > stats.budget) throw new SearchBudgetError(stats.budget);
  const moves = orderedMoves(pos);
  if (moves.length === 0) return { score: -(WIN - ply), pv: [] };
  const capturing = (moves[0] as Move).captured.length > 0;
  if (depth <= 0 && !capturing) return { score: materialBalance(pos, pos.turn), pv: [] };
  if (depth <= -QUIESCENCE_CAP) {
    stats.truncated = true;
    return { score: materialBalance(pos, pos.turn), pv: [] };
  }
  let best: Scored = { score: -Infinity, pv: [] };
  let a = alpha;
  for (const m of moves) {
    const child = negamax(applyMove(pos, m), depth - 1, -beta, -a, ply + 1, stats);
    const score = -child.score;
    if (score > best.score) best = { score, pv: [m, ...child.pv] };
    if (score > a) a = score;
    if (a >= beta) break;
  }
  return best;
}

/** Точные оценки всех ходов корня на глубине depth (полуходов). Сверх бюджета — SearchBudgetError. */
export function searchRoot(pos: Position, depth: number, opts: SearchOptions = {}): SearchResult {
  const stats = newStats(opts);
  const scores = orderedMoves(pos).map((move): RootScore => {
    const child = negamax(applyMove(pos, move), depth - 1, -Infinity, Infinity, 1, stats);
    return { move, score: -child.score, pv: [move, ...child.pv] };
  });
  const sorted = [...scores].sort((x, y) => y.score - x.score);
  return { scores: sorted, depth, nodes: stats.nodes, truncated: stats.truncated };
}

/** Лучший ход на глубине depth или null, если ходов нет. */
export function bestMove(pos: Position, depth: number, opts: SearchOptions = {}): RootScore | null {
  const stats = newStats(opts);
  const moves = orderedMoves(pos);
  if (moves.length === 0) return null;
  const root = negamax(pos, depth, -Infinity, Infinity, 0, stats);
  const move = root.pv[0] ?? (moves[0] as Move);
  return { move, score: root.score, pv: root.pv.length > 0 ? root.pv : [move] };
}

/** Выигрыш/проигрыш сводятся к ±WIN: любой выигрыш равен любому другому выигрышу. */
export function normalizeScore(score: number): number {
  if (score > WIN_THRESHOLD) return WIN;
  if (score < -WIN_THRESHOLD) return -WIN;
  return score;
}

/** Через сколько полуходов выигрыш (score > 0) или проигрыш (score < 0); null — не решено. */
export function pliesToResult(score: number): number | null {
  return Math.abs(score) > WIN_THRESHOLD ? WIN - Math.abs(score) : null;
}

/** Ход по записи урока: алгебраическая ('c3-b4', 'b2:d4:f6') или официальная запись ядра. */
export function findMove(pos: Position, text: string): Move | null {
  const t = text.trim();
  const legal = legalSequences(pos);
  const hit = legal.find(
    (m) => moveToText(pos.variant, m, 'algebraic') === t || moveToText(pos.variant, m, 'official', legal) === t,
  );
  return hit ?? null;
}

/** Ход в официальной записи (русские — 'c3-d4', международные — '32-28'). */
export function moveText(pos: Position, m: Move): string {
  return moveToText(pos.variant, m, 'official', legalSequences(pos));
}
