/// <reference types="node" />
/**
 * V2 — легальность шага (CONTRACT «Правила проверки»): позиция законна и очередь хода есть,
 * каждый ход линий `expected` легален по порядку, ход ошибки и ответ на него легальны в позиции шага,
 * поля `marks` существуют на доске.
 * Шахматы — chess.js, ходы UCI (с буквой превращения). Шашки — ядро src/draughts, ходы — алгебраическая
 * запись ядра (moveToText(variant, m, 'algebraic')).
 */
import { createRequire } from 'node:module';
import { Chess, validateFen } from 'chess.js';
import type { GameId } from '../../puzzles/types';
import { applyMove, legalSequences, moveToText, parseFen } from '../../draughts';
import type { Position, Variant } from '../../draughts/types';
import { boardSize, isPromotionSquare } from '../../draughts/board';
import type { CheckResult, LessonStep } from '../types';

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const SQUARE_RE = /^([a-z])(\d{1,2})$/;
const CHESS_BOARD = 8;
const DRAUGHTS_BY = 'ядро шашек src/draughts';

function chessJsVersion(): string {
  try {
    const pkg = createRequire(import.meta.url)('chess.js/package.json') as { version?: unknown };
    return typeof pkg.version === 'string' ? pkg.version : '?';
  } catch {
    return '?';
  }
}

export const CHESS_BY = `chess.js@${chessJsVersion()}`;

/** Результат одной позиции: ошибка или «доска» для применения ходов. */
type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: string };

/** Правила игры для V2: разбор позиции и применение хода в записи урока. */
interface Rules<P> {
  readonly parse: (value: string) => Outcome<P>;
  readonly play: (pos: P, move: string) => Outcome<P>;
  readonly size: number;
}

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ——— шахматы ———

function parseChess(fen: string): Outcome<string> {
  const v = validateFen(fen);
  if (!v.ok) return { ok: false, why: `позиция незаконна: ${v.error ?? 'неверный FEN'}` };
  try {
    return { ok: true, value: new Chess(fen).fen() };
  } catch (e) {
    return { ok: false, why: `позиция незаконна: ${errText(e)}` };
  }
}

function playChess(fen: string, uci: string): Outcome<string> {
  if (!UCI_RE.test(uci)) return { ok: false, why: `ход «${uci}» не в записи UCI (например d1d8, a7a8q)` };
  const chess = new Chess(fen);
  const move = chess.moves({ verbose: true }).find((m) => m.lan === uci);
  if (!move) return { ok: false, why: `ход ${uci} нелегален` };
  chess.move(move.san);
  return { ok: true, value: chess.fen() };
}

const CHESS_RULES: Rules<string> = { parse: parseChess, play: playChess, size: CHESS_BOARD };

// ——— шашки ———

/** Простая на своём поле превращения в начале хода невозможна: она уже была бы дамкой. */
function strayMen(pos: Position): readonly number[] {
  return [...pos.pieces.entries()]
    .filter(([n, p]) => !p.king && isPromotionSquare(pos.variant, p.color, n))
    .map(([n]) => n);
}

function parseDraughts(variant: Variant, fen: string): Outcome<Position> {
  try {
    const pos = parseFen(variant, fen);
    const stray = strayMen(pos);
    if (stray.length > 0) return { ok: false, why: `позиция незаконна: простая на поле превращения (${stray.join(', ')})` };
    return { ok: true, value: pos };
  } catch (e) {
    return { ok: false, why: `позиция незаконна: ${errText(e)}` };
  }
}

/**
 * Ищем среди всех путей legalSequences, а не только legalMoves: legalMoves оставляет один маршрут
 * на тройку «откуда, куда, взятые», и верная запись другого маршрута была бы отклонена.
 */
function playDraughts(pos: Position, text: string): Outcome<Position> {
  const move = legalSequences(pos).find((m) => moveToText(pos.variant, m, 'algebraic') === text);
  if (!move) return { ok: false, why: `ход ${text} нелегален (учтены обязательный бой и правило большинства)` };
  return { ok: true, value: applyMove(pos, move) };
}

function draughtsRules(variant: Variant): Rules<Position> {
  return { parse: (v) => parseDraughts(variant, v), play: playDraughts, size: boardSize(variant) };
}

// ——— общее ———

function lineIssues<P>(rules: Rules<P>, start: P, line: readonly string[], label: string): readonly string[] {
  let pos = start;
  for (const [i, move] of line.entries()) {
    const r = rules.play(pos, move);
    if (!r.ok) return [`${label}, полуход ${i + 1}: ${r.why}`];
    pos = r.value;
  }
  return [];
}

function markIssues(marks: LessonStep['marks'], size: number): readonly string[] {
  return Object.keys(marks ?? {}).flatMap((sq) => {
    const m = SQUARE_RE.exec(sq);
    const col = m ? m[1]!.charCodeAt(0) - 97 : -1;
    const row = m ? Number(m[2]) : 0;
    return col >= 0 && col < size && row >= 1 && row <= size ? [] : [`пометка на поле ${sq}: такого поля нет на доске ${size}×${size}`];
  });
}

function stepIssues<P>(rules: Rules<P>, step: LessonStep): readonly string[] {
  const start = rules.parse(step.position.value);
  if (!start.ok) return [start.why];
  const expected = step.expected.flatMap((e, i) => lineIssues(rules, start.value, e.line, `линия ${i + 1}`));
  const mistakes = step.mistakes.flatMap((m, i) =>
    lineIssues(rules, start.value, m.reply === undefined ? [m.move] : [m.move, m.reply], `ошибка ${i + 1}`),
  );
  return [...expected, ...mistakes, ...markIssues(step.marks, rules.size)];
}

/** V2 для шага. Вариант правил берётся из игры урока. */
export function checkLegal(step: LessonStep, game: GameId): CheckResult {
  const issues = game === 'chess' ? stepIssues(CHESS_RULES, step) : stepIssues(draughtsRules(game), step);
  const by = game === 'chess' ? CHESS_BY : DRAUGHTS_BY;
  return issues.length === 0
    ? { id: 'V2-legal', result: 'pass', by }
    : { id: 'V2-legal', result: 'fail', by, note: issues.join('; ') };
}
