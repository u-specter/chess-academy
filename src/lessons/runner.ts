/**
 * Ход по шагу урока (веха M5): чистые функции без Vue, каждая возвращает новое состояние.
 *
 * Чем шаг урока отличается от задачи (src/puzzles/runner.ts):
 * - первым ходит ученик, хода соперника «для завязки» нет;
 * - линий решения может быть несколько (`expected`), годится любая — они сужаются по сыгранным ходам;
 * - линия может кончаться ответом соперника: шаг пройден после этого ответа;
 * - `expected: []` — шаг только показывает позицию, он пройден сразу;
 * - ход из `mistakes` опровергается ответом из урока (ходы проверены валидатором V2 от начала шага).
 *
 * Мат в шахматах и победа в шашках засчитываются всегда — как в задачах.
 */
import { ChessPosition, type PlayedMove } from '../chess/position';
import { applyMove, gameResult, legalMoves, legalSequences, moveKey, moveToText, parseFen } from '../draughts/index';
import type { Move, Position } from '../draughts/types';
import type { GameId } from '../puzzles/types';
import type { LessonStep } from '../content/types';

export type StepBoard =
  | { readonly game: 'chess'; readonly position: ChessPosition }
  | { readonly game: 'russian' | 'international'; readonly position: Position };

/** Ход ученика с доски. */
export type StepInput =
  | { readonly game: 'chess'; readonly move: PlayedMove }
  | { readonly game: 'russian' | 'international'; readonly move: Move };

export interface StepRun {
  readonly step: LessonStep;
  readonly start: StepBoard;
  readonly board: StepBoard;
  /** Сторона ученика. */
  readonly side: 'w' | 'b';
  /** Сыгранные ходы в записи урока (UCI или алгебраическая запись ядра шашек). */
  readonly line: readonly string[];
  /** Те же ходы для показа: «Лd8#», «c3:e5». */
  readonly shown: readonly string[];
  readonly done: boolean;
}

export type StepResult =
  | { readonly kind: 'correct'; readonly run: StepRun; readonly reply: boolean }
  /** Типичная ошибка из урока: показать ход ученика, ответ соперника и объяснение. */
  | {
      readonly kind: 'mistake';
      readonly moveText: string;
      readonly text: string;
      readonly after: StepBoard;
      readonly refuted: StepBoard | null;
      readonly replyText: string;
    }
  | { readonly kind: 'wrong'; readonly moveText: string };

/** Начать шаг с исходной позиции. Шаг без линий решения сразу пройден. */
export function startStep(game: GameId, step: LessonStep): StepRun {
  const start = parseBoard(game, step.position.value);
  return { step, start, board: start, side: sideToMove(start), line: [], shown: [], done: step.expected.length === 0 };
}

/** Линии решения, которые совпадают со сделанными ходами. */
function candidates(run: StepRun): readonly (readonly string[])[] {
  return run.step.expected
    .map((e) => e.line)
    .filter((line) => line.length > run.line.length && run.line.every((m, i) => line[i] === m));
}

/** Ход ученика. */
export function playStep(run: StepRun, input: StepInput): StepResult {
  if (run.done || input.game !== run.board.game) return { kind: 'wrong', moveText: '' };
  const played = playInput(run.board, input);
  const lines = candidates(run);
  const ply = run.line.length;
  const matched = lines.filter((l) => sameMove(run.board, l[ply], played));
  if (matched.length > 0 || isWin(played.after)) {
    const line = [...run.line, matched[0]?.[ply] ?? played.text];
    const next: StepRun = { ...run, board: played.after, line, shown: [...run.shown, played.shown] };
    // Пройдено, если ход победный или какая-то линия кончилась этим ходом.
    const done = isWin(played.after) || matched.length === 0 || matched.some((l) => l.length === line.length);
    return { kind: 'correct', run: { ...next, done }, reply: !done };
  }
  const mistake = ply === 0 ? run.step.mistakes.find((m) => sameMove(run.board, m.move, played)) : undefined;
  if (!mistake) return { kind: 'wrong', moveText: played.shown };
  const reply = mistake.reply === undefined ? null : playText(played.after, mistake.reply);
  return {
    kind: 'mistake',
    moveText: played.shown,
    text: mistake.text,
    after: played.after,
    refuted: reply?.after ?? null,
    replyText: reply?.shown ?? '',
  };
}

/** Ответ соперника по линии урока. Если ответов больше нет — шаг пройден. */
export function applyStepReply(run: StepRun): StepRun {
  if (run.done) return run;
  const line = candidates(run)[0];
  const text = line?.[run.line.length];
  if (!line || text === undefined) return { ...run, done: true };
  const reply = playText(run.board, text);
  const next = [...run.line, text];
  const done = isWin(reply.after) || candidates({ ...run, line: next }).every((l) => l.length === next.length);
  return { ...run, board: reply.after, line: next, shown: [...run.shown, reply.shown], done };
}

/** Поля следующего хода ученика (откуда, через какие поля, куда) — для «Показать ход». */
export function nextStepSquares(run: StepRun): readonly string[] {
  if (run.done) return [];
  const text = candidates(run)[0]?.[run.line.length];
  if (!text) return [];
  return run.board.game === 'chess' ? [text.slice(0, 2), text.slice(2, 4)] : text.split(/[-:]/);
}

// ——— Доска ———

function parseBoard(game: GameId, value: string): StepBoard {
  if (game === 'chess') return { game, position: ChessPosition.fromFen(value) };
  return { game, position: parseFen(game, value) };
}

function sideToMove(board: StepBoard): 'w' | 'b' {
  if (board.game === 'chess') return board.position.turn();
  return board.position.turn === 'white' ? 'w' : 'b';
}

function isWin(board: StepBoard): boolean {
  return board.game === 'chess' ? board.position.isCheckmate() : gameResult(board.position) !== null;
}

interface Played {
  /** Запись урока: UCI или алгебраическая запись ядра. */
  readonly text: string;
  readonly shown: string;
  readonly after: StepBoard;
  /** Ключ хода для сравнения: у шашек — от, куда и множество взятых (пути с одним итогом — один ход). */
  readonly key: string;
}

function playInput(board: StepBoard, input: StepInput): Played {
  if (board.game === 'chess' && input.game === 'chess') {
    const m = input.move;
    return { text: m.uci, shown: m.ru, after: { game: 'chess', position: m.position }, key: m.uci };
  }
  if (board.game !== 'chess' && input.game !== 'chess') return draughtsPlayed(board.game, board.position, input.move);
  throw new Error('Ход не той игры');
}

function draughtsPlayed(game: 'russian' | 'international', position: Position, move: Move): Played {
  return {
    text: moveToText(game, move, 'algebraic'),
    shown: moveToText(game, move, 'official', legalMoves(position)),
    after: { game, position: applyMove(position, move) },
    key: moveKey(move),
  };
}

/** Сыграть ход из записи урока. Ходы урока проверены валидатором, так что нелегальный — ошибка данных. */
function playText(board: StepBoard, text: string): Played {
  if (board.game === 'chess') {
    const m = board.position.playUci(text);
    if (!m) throw new Error(`Ход ${text} нелегален в позиции урока`);
    return { text, shown: m.ru, after: { game: 'chess', position: m.position }, key: m.uci };
  }
  const move = legalSequences(board.position).find((m) => moveToText(board.game, m, 'algebraic') === text);
  if (!move) throw new Error(`Ход ${text} нелегален в позиции урока`);
  return draughtsPlayed(board.game, board.position, move);
}

function sameMove(board: StepBoard, text: string | undefined, played: Played): boolean {
  if (text === undefined) return false;
  if (board.game === 'chess') return text === played.key;
  const move = legalSequences(board.position).find((m) => moveToText(board.game, m, 'algebraic') === text);
  return move !== undefined && moveKey(move) === played.key;
}
