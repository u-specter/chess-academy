/**
 * Ход решения задачи: чистые функции без Vue. Шахматы — поверх ChessPosition (chess.js),
 * шашки — поверх ядра. Каждая функция возвращает новое состояние, старое не меняется.
 */
import { ChessPosition, type PlayedMove } from '../chess/position';
import { formatMoveList } from '../chess/move-list';
import { applyMove, gameResult, legalMoves, moveToText, parseFen } from '../draughts/index';
import type { Move, Position } from '../draughts/types';
import type { ChessPuzzle, DraughtsPuzzle, Puzzle } from './types';

/** Сыгранный ход: запись для показа. */
export interface Shown {
  readonly text: string;
  readonly from: string;
  readonly to: string;
}

interface RunBase {
  /** Сторона ученика. */
  readonly side: 'w' | 'b';
  /** Индекс следующего ожидаемого хода в линии задачи. */
  readonly ply: number;
  readonly played: readonly Shown[];
  /** Задача решена. */
  readonly done: boolean;
  /** Номер хода и очередь у первого показанного хода — для записи «12… Фxb2 13. Лd8#». */
  readonly firstNumber: number;
  readonly firstToMove: 'w' | 'b';
}

export interface ChessRun extends RunBase {
  readonly game: 'chess';
  readonly puzzle: ChessPuzzle;
  readonly position: ChessPosition;
}

export interface DraughtsRun extends RunBase {
  readonly game: 'russian' | 'international';
  readonly puzzle: DraughtsPuzzle;
  readonly position: Position;
}

export type Run = ChessRun | DraughtsRun;

/** Итог хода ученика. reply — нужен ли ответ соперника (его делает applyReply). */
export type UserResult =
  | { readonly kind: 'correct'; readonly run: Run; readonly reply: boolean }
  | { readonly kind: 'wrong'; readonly text: string };

/** Начать задачу. В шахматах сразу делается ход соперника из базы Lichess (moves[0]). */
export function startRun(puzzle: Puzzle): Run {
  return puzzle.game === 'chess' ? startChess(puzzle) : startDraughts(puzzle);
}

function startChess(puzzle: ChessPuzzle): ChessRun {
  const initial = ChessPosition.fromFen(puzzle.fen);
  const firstToMove = initial.turn();
  const setup = initial.playUci(mustGet(puzzle.moves, 0));
  if (!setup) throw new Error(`Задача ${puzzle.id}: первый ход нелегален`);
  return {
    game: 'chess',
    puzzle,
    position: setup.position,
    side: setup.position.turn(),
    ply: 1,
    played: [shownChess(setup)],
    done: false,
    firstNumber: initial.moveNumber(),
    firstToMove,
  };
}

function startDraughts(puzzle: DraughtsPuzzle): DraughtsRun {
  const position = parseFen(puzzle.game, puzzle.fen);
  const side = position.turn === 'white' ? 'w' : 'b';
  return { game: puzzle.game, puzzle, position, side, ply: 0, played: [], done: false, firstNumber: 1, firstToMove: side };
}

/** Ход ученика в шахматах. Мат засчитывается всегда, даже если в базе другой матующий ход. */
export function playChess(run: ChessRun, move: PlayedMove): UserResult {
  const expected = run.puzzle.moves[run.ply];
  const mate = move.position.isCheckmate();
  if (move.uci !== expected && !mate) return { kind: 'wrong', text: move.ru };
  const ply = run.ply + 1;
  const done = mate || ply >= run.puzzle.moves.length;
  const next: ChessRun = { ...run, position: move.position, ply, done, played: [...run.played, shownChess(move)] };
  return { kind: 'correct', run: next, reply: !done };
}

/** Ход ученика в шашках: сверяется алгебраическая запись (у русских — весь путь взятия). */
export function playDraughts(run: DraughtsRun, move: Move): UserResult {
  const variant = run.puzzle.game;
  const expected = run.puzzle.solution[run.ply];
  const text = moveToText(variant, move, 'algebraic');
  const position = applyMove(run.position, move);
  const won = gameResult(position) !== null;
  if (text !== expected && !won) return { kind: 'wrong', text: officialText(run.position, move) };
  const ply = run.ply + 1;
  const done = won || ply >= run.puzzle.solution.length;
  const shown = shownDraughts(run.position, move);
  return { kind: 'correct', run: { ...run, position, ply, done, played: [...run.played, shown] }, reply: !done };
}

/** Ответ соперника по линии задачи. */
export function applyReply(run: Run): Run {
  if (run.done) return run;
  return run.game === 'chess' ? replyChess(run) : replyDraughts(run);
}

function replyChess(run: ChessRun): ChessRun {
  const reply = run.position.playUci(mustGet(run.puzzle.moves, run.ply));
  if (!reply) throw new Error(`Задача ${run.puzzle.id}: ответ соперника нелегален`);
  return { ...run, position: reply.position, ply: run.ply + 1, played: [...run.played, shownChess(reply)] };
}

function replyDraughts(run: DraughtsRun): DraughtsRun {
  const move = findDraughtsMove(run.position, mustGet(run.puzzle.solution, run.ply));
  const position = applyMove(run.position, move);
  return { ...run, position, ply: run.ply + 1, played: [...run.played, shownDraughts(run.position, move)] };
}

/** Подсказка второго уровня: поле фигуры, которой нужно ходить. */
export function hintSquare(run: Run): string | null {
  if (run.done) return null;
  if (run.game === 'chess') return run.puzzle.moves[run.ply]?.slice(0, 2) ?? null;
  const text = run.puzzle.solution[run.ply];
  return text ? (text.split(/[-:]/)[0] ?? null) : null;
}

/** Поля следующего хода ученика (откуда и куда) — для показа решения на доске. */
export function nextMoveSquares(run: Run): readonly string[] {
  if (run.done) return [];
  if (run.game === 'chess') {
    const uci = run.puzzle.moves[run.ply];
    return uci ? [uci.slice(0, 2), uci.slice(2, 4)] : [];
  }
  const text = run.puzzle.solution[run.ply];
  return text ? text.split(/[-:]/) : [];
}

/** Запись сыгранных ходов: «23… Фxb2 24. Лd8#». */
export function playedText(run: Run): string {
  return formatMoveList(
    run.played.map((m) => m.text),
    run.firstToMove,
    run.firstNumber,
  );
}

/** Полная линия решения от начала задачи (с ходом соперника из базы). */
export function solutionText(puzzle: Puzzle): string {
  let run: Run = startRun(puzzle);
  while (!run.done) {
    const step = playExpected(run);
    run = step.reply ? applyReply(step.run) : step.run;
  }
  return playedText(run);
}

/** Сделать за ученика ожидаемый ход (для показа решения). */
function playExpected(run: Run): { run: Run; reply: boolean } {
  if (run.game === 'chess') {
    const move = run.position.playUci(mustGet(run.puzzle.moves, run.ply));
    if (!move) throw new Error(`Задача ${run.puzzle.id}: ход решения нелегален`);
    const r = playChess(run, move);
    if (r.kind === 'wrong') throw new Error(`Задача ${run.puzzle.id}: решение не сходится`);
    return r;
  }
  const r = playDraughts(run, findDraughtsMove(run.position, mustGet(run.puzzle.solution, run.ply)));
  if (r.kind === 'wrong') throw new Error(`Задача ${run.puzzle.id}: решение не сходится`);
  return r;
}

function findDraughtsMove(position: Position, text: string): Move {
  const move = legalMoves(position).find((m) => moveToText(position.variant, m, 'algebraic') === text);
  if (!move) throw new Error(`Ход ${text} нелегален в позиции задачи`);
  return move;
}

function officialText(position: Position, move: Move): string {
  return moveToText(position.variant, move, 'official', legalMoves(position));
}

function shownChess(m: PlayedMove): Shown {
  return { text: m.ru, from: m.from, to: m.to };
}

function shownDraughts(position: Position, move: Move): Shown {
  const squares = moveToText(position.variant, move, 'algebraic').split(/[-:]/);
  return { text: officialText(position, move), from: squares[0] ?? '', to: squares[squares.length - 1] ?? '' };
}

function mustGet<T>(list: readonly T[], i: number): T {
  const v = list[i];
  if (v === undefined) throw new Error(`Нет хода с индексом ${i}`);
  return v;
}
