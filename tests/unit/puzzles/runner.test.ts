import { describe, expect, it } from 'vitest';
import type { PlayedMove } from '../../../src/chess/position';
import { legalMoves, moveToText } from '../../../src/draughts/index';
import type { Move } from '../../../src/draughts/types';
import { fenFromAlgebraic } from '../../../src/draughts/ui/setup';
import {
  applyReply,
  hintSquare,
  nextMoveSquares,
  playChess,
  playDraughts,
  playedText,
  solutionText,
  startRun,
  type ChessRun,
  type DraughtsRun,
  type Run,
} from '../../../src/puzzles/runner';
import type { ChessPuzzle, DraughtsPuzzle } from '../../../src/puzzles/types';

// Задача Lichess 00Mbv (CC0), данные из research/04 §2.1.
const P00MBV: ChessPuzzle = {
  id: 'lichess:00Mbv',
  game: 'chess',
  fen: '2k2b1r/pp3ppp/1n6/BN2p1P1/2Q1Nn1P/8/PP3P2/2KR4 b - - 0 24',
  moves: ['b6c4', 'd1d8'],
  rating: 1463,
  motif: 'mateIn1',
  themes: ['mate', 'mateIn1', 'middlegame', 'oneMove', 'operaMate'],
  source: { kind: 'lichess', url: 'https://lichess.org/game/h1QfViUk/black#48' },
};

// Учебная линия для проверки механики (ученик — чёрные, два своих хода).
const LINE: ChessPuzzle = {
  ...P00MBV,
  id: 'test:line',
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
  themes: [],
};

// Два мата в один ход: Лg8# и Лh8#.
const TWO_MATES: ChessPuzzle = {
  ...P00MBV,
  id: 'test:two-mates',
  fen: 'k7/8/1K6/8/8/8/8/6RR b - - 0 40',
  moves: ['a8b8', 'g1g8'],
  themes: ['mate', 'mateIn1'],
};

const RUSSIAN: DraughtsPuzzle = {
  id: 'design:russian:1',
  game: 'russian',
  fen: fenFromAlgebraic('russian', 'W', ['a1', 'b2', 'c3', 'g1'], ['a5', 'e5', 'h6']),
  solution: ['c3-b4', 'a5:c3', 'b2:d4:f6'],
  rating: 1000,
  motif: 'sacrifice-double',
  task: 'Белые начинают и выигрывают шашку.',
  hint: 'Бить обязательно.',
  source: { kind: 'design' },
};

function chessMove(run: Run, uci: string): PlayedMove {
  const pos = (run as ChessRun).position;
  const m = pos.playUci(uci);
  if (!m) throw new Error(`нелегален ${uci}`);
  return m;
}

function draughtsMove(run: Run, text: string): Move {
  const pos = (run as DraughtsRun).position;
  const m = legalMoves(pos).find((x) => moveToText(pos.variant, x, 'algebraic') === text);
  if (!m) throw new Error(`нелегален ${text}`);
  return m;
}

describe('шахматная задача Lichess', () => {
  it('сразу делает ход соперника и отдаёт ход ученику', () => {
    const run = startRun(P00MBV);
    expect(run.side).toBe('w');
    expect(run.ply).toBe(1);
    expect(playedText(run)).toBe('24… Кxc4');
  });

  it('верный ход решает задачу', () => {
    const run = startRun(P00MBV) as ChessRun;
    const r = playChess(run, chessMove(run, 'd1d8'));
    expect(r.kind).toBe('correct');
    if (r.kind !== 'correct') return;
    expect(r.run.done).toBe(true);
    expect(r.reply).toBe(false);
    expect(playedText(r.run)).toBe('24… Кxc4 25. Лd8#');
  });

  it('неверный ход не меняет состояние и называется по-русски', () => {
    const run = startRun(P00MBV) as ChessRun;
    const r = playChess(run, chessMove(run, 'c1b1'));
    expect(r).toEqual({ kind: 'wrong', text: 'Крb1' });
    expect(run.ply).toBe(1);
  });

  it('любой мат засчитывается, даже если в базе другой', () => {
    const run = startRun(TWO_MATES) as ChessRun;
    const r = playChess(run, chessMove(run, 'h1h8'));
    expect(r.kind).toBe('correct');
    if (r.kind === 'correct') expect(r.run.done).toBe(true);
  });

  it('ученик за чёрных: ответ соперника, нумерация и подсказка', () => {
    let run: Run = startRun(LINE);
    expect(run.side).toBe('b');
    expect(hintSquare(run)).toBe('e7');
    expect(nextMoveSquares(run)).toEqual(['e7', 'e5']);
    const r = playChess(run as ChessRun, chessMove(run, 'e7e5'));
    expect(r.kind === 'correct' && r.reply).toBe(true);
    if (r.kind !== 'correct') return;
    run = applyReply(r.run);
    expect(playedText(run)).toBe('1. e4 e5 2. Кf3');
    const last = playChess(run as ChessRun, chessMove(run, 'b8c6'));
    expect(last.kind === 'correct' && last.run.done).toBe(true);
    expect(hintSquare(last.kind === 'correct' ? last.run : run)).toBeNull();
  });

  it('текст решения — вся линия', () => {
    expect(solutionText(P00MBV)).toBe('24… Кxc4 25. Лd8#');
    expect(solutionText(LINE)).toBe('1. e4 e5 2. Кf3 Кc6');
  });

  it('превращение сверяется с фигурой', () => {
    const promo: ChessPuzzle = { ...P00MBV, id: 'test:promo', fen: '7k/P7/8/8/8/8/8/K7 b - - 0 1', moves: ['h8g8', 'a7a8q'], themes: [] };
    const run = startRun(promo) as ChessRun;
    const under = run.position.play('a7', 'a8', 'n');
    expect(under && playChess(run, under).kind).toBe('wrong');
    const queen = run.position.play('a7', 'a8', 'q');
    expect(queen && playChess(run, queen).kind).toBe('correct');
  });
});

describe('шашечная задача', () => {
  it('жертва и двойной удар: ответ соперника по линии', () => {
    let run: Run = startRun(RUSSIAN);
    expect(run.side).toBe('w');
    expect(hintSquare(run)).toBe('c3');
    const first = playDraughts(run as DraughtsRun, draughtsMove(run, 'c3-b4'));
    expect(first.kind === 'correct' && first.reply).toBe(true);
    if (first.kind !== 'correct') return;
    run = applyReply(first.run);
    expect(run.ply).toBe(2);
    const last = playDraughts(run as DraughtsRun, draughtsMove(run, 'b2:d4:f6'));
    expect(last.kind === 'correct' && last.run.done).toBe(true);
    if (last.kind === 'correct') expect(playedText(last.run)).toBe('1. c3-b4 a5:c3 2. b2:d4:f6');
  });

  it('другой ход — неверно', () => {
    const run = startRun(RUSSIAN) as DraughtsRun;
    const r = playDraughts(run, draughtsMove(run, 'g1-h2'));
    expect(r).toEqual({ kind: 'wrong', text: 'g1-h2' });
  });

  it('текст решения', () => {
    expect(solutionText(RUSSIAN)).toBe('1. c3-b4 a5:c3 2. b2:d4:f6');
  });
});
