import { Chess, type Move } from 'chess.js';
import { describe, expect, it } from 'vitest';
import excludeRaw from '../../../scripts/chess-pack-exclude.json?raw';
import raw from '../../../src/puzzles/data/chess.json?raw';
import { CHESS_MOTIFS } from '../../../src/puzzles/motifs-chess';
import type { ChessPuzzle } from '../../../src/puzzles/types';

// Пакет задач Lichess, собранный scripts/build-chess-pack.mjs (контракт: src/puzzles/CONTRACT.md, раздел A)
const PACK = JSON.parse(raw) as readonly ChessPuzzle[];
// Задачи, исключённые после проверки Stockfish (модуль K): сборщик их больше не берёт
const EXCLUDED = JSON.parse(excludeRaw) as readonly { readonly id: string; readonly reason: string }[];

const MIN_RATING = 600;
const MAX_RATING = 2200; // не включая
const BUCKET = 200;
const MIN_CELL = 3;
const MAX_STUDENT_MOVES = 4;
/** Проигрывание 1500+ линий в chess.js под параллельной нагрузкой не укладывается в 5 с по умолчанию. */
const HEAVY_TIMEOUT_MS = 30_000;
const META_TAGS = new Set([
  'short', 'long', 'veryLong', 'oneMove', 'opening', 'middlegame', 'endgame', 'advantage', 'crushing',
  'equality', 'master', 'masterVsMaster', 'superGM', 'mate',
]);

/** `mate`, `mateInN`, `…Mate` — задача кончается матом. */
function isMateTag(tag: string): boolean {
  return tag === 'mate' || /^mateIn\d$/.test(tag) || /Mate$/.test(tag);
}

/** Проигрывает линию; возвращает финальную позицию или текст ошибки. */
function replay(p: ChessPuzzle): Chess | string {
  const game = new Chess(p.fen);
  for (const uci of p.moves) {
    try {
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return `${p.id}: нелегальный ход ${uci}`;
    }
  }
  return game;
}

/** Первый ход ученика (moves[1]) и позиция после него. */
function firstStudentMove(p: ChessPuzzle): { move: Move; after: Chess } {
  const game = new Chess(p.fen);
  for (const uci of p.moves.slice(0, 1)) {
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  const uci = p.moves[1] ?? '';
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return { move, after: game };
}

/** Поля фигур, которые дают шах королю стороны, чей ход. */
function checkers(game: Chess): string[] {
  const color = game.turn();
  const [king] = game.findPiece({ type: 'k', color });
  return king ? game.attackers(king, color === 'w' ? 'b' : 'w') : [];
}

/** Куда встали фигуры, сделавшие ход (при рокировке — король и ладья). */
function movedSquares(m: Move): string[] {
  const rank = m.to[1] ?? '';
  if (m.isKingsideCastle()) return [m.to, `f${rank}`];
  if (m.isQueensideCastle()) return [m.to, `d${rank}`];
  return [m.to];
}

/** Условие мотива на первом ходе ученика: подсказка первого уровня не должна уводить в сторону. */
const FIRST_MOVE_RULES: Readonly<Record<string, (move: Move, after: Chess) => boolean>> = {
  enPassant: (m) => m.isEnPassant(),
  underPromotion: (m) => m.isPromotion() && m.promotion !== 'q',
  castling: (m) => m.isKingsideCastle() || m.isQueensideCastle(),
  quietMove: (m, after) => !m.isCapture() && !m.isEnPassant() && !after.inCheck(),
  doubleCheck: (_m, after) => checkers(after).length >= 2,
  discoveredCheck: (m, after) => checkers(after).some((sq) => !movedSquares(m).includes(sq)),
};

describe('пакет шахматных задач Lichess', () => {
  it('около 1500 задач', () => {
    expect(PACK.length).toBeGreaterThanOrEqual(1200);
    expect(PACK.length).toBeLessThanOrEqual(1800);
  });

  it('id уникальны и в формате lichess:<PuzzleId>', () => {
    const ids = PACK.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^lichess:[A-Za-z0-9]+$/);
  });

  it('поля задачи по контракту', () => {
    for (const p of PACK) {
      expect(p.game).toBe('chess');
      expect(p.rating).toBeGreaterThanOrEqual(MIN_RATING);
      expect(p.rating).toBeLessThan(MAX_RATING);
      expect(p.moves.length % 2, p.id).toBe(0); // ход соперника + ученик/соперник…, последний — ученика
      expect(p.moves.length).toBeGreaterThanOrEqual(2);
      expect(p.moves.length / 2).toBeLessThanOrEqual(MAX_STUDENT_MOVES);
      for (const m of p.moves) expect(m).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
      expect(p.source.kind).toBe('lichess');
      expect(p.source.url).toMatch(/^https:\/\/lichess\.org\//);
    }
  });

  it('мотив есть в CHESS_MOTIFS, среди тегов задачи и не мета-тег', () => {
    for (const p of PACK) {
      expect(CHESS_MOTIFS[p.motif], p.id).toBeDefined();
      expect(p.themes).toContain(p.motif);
      expect(META_TAGS.has(p.motif)).toBe(false);
    }
  });

  it('каждая линия легальна в chess.js, а задачи с матовым тегом кончаются матом', () => {
    const errors: string[] = [];
    for (const p of PACK) {
      const result = replay(p);
      if (typeof result === 'string') errors.push(result);
      else if (p.themes.some(isMateTag) && !result.isCheckmate()) errors.push(`${p.id}: нет мата`);
    }
    expect(errors).toEqual([]);
  }, HEAVY_TIMEOUT_MS);

  it.each(Object.keys(FIRST_MOVE_RULES))('мотив %s — это первый ход ученика', (motif) => {
    const puzzles = PACK.filter((p) => p.motif === motif);
    const rule = FIRST_MOVE_RULES[motif];
    expect(rule).toBeDefined();
    const wrong = puzzles.filter((p) => {
      const { move, after } = firstStudentMove(p);
      return !rule?.(move, after);
    });
    expect(wrong.map((p) => p.id)).toEqual([]);
  }, HEAVY_TIMEOUT_MS);

  it('в каждой непустой клетке «мотив × корзина 200» не меньше трёх задач', () => {
    const cells = new Map<string, number>();
    for (const p of PACK) {
      const key = `${p.motif}|${Math.floor((p.rating - MIN_RATING) / BUCKET)}`;
      cells.set(key, (cells.get(key) ?? 0) + 1);
    }
    const thin = [...cells].filter(([, n]) => n < MIN_CELL);
    expect(thin).toEqual([]);
  });

  it('у каждой задачи есть «сестра» того же мотива в пределах ±200', () => {
    for (const p of PACK) {
      const sister = PACK.find((q) => q.id !== p.id && q.motif === p.motif && Math.abs(q.rating - p.rating) <= BUCKET);
      expect(sister, p.id).toBeDefined();
    }
  }, HEAVY_TIMEOUT_MS);

  it('исключённые после проверки движком задачи в пакет не попали', () => {
    expect(EXCLUDED.length).toBeGreaterThan(0);
    const ids = new Set(PACK.map((p) => p.id));
    for (const e of EXCLUDED) {
      expect(e.id).toMatch(/^lichess:[A-Za-z0-9]+$/);
      expect(e.reason.trim(), e.id).not.toBe('');
      expect(ids.has(e.id), e.id).toBe(false);
    }
  });

  it('порядок детерминирован: по рейтингу, затем по id', () => {
    const sorted = [...PACK].sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    expect(PACK.map((p) => p.id)).toEqual(sorted.map((p) => p.id));
  });
});

describe('CHESS_MOTIFS', () => {
  it('набор мотивов совпадает с мотивами пакета', () => {
    const used = [...new Set(PACK.map((p) => p.motif))].sort();
    expect(Object.keys(CHESS_MOTIFS).sort()).toEqual(used);
  });

  it('у каждого мотива непустые ru и hint, ru начинается со строчной', () => {
    for (const [key, m] of Object.entries(CHESS_MOTIFS)) {
      expect(m.ru.trim(), key).not.toBe('');
      expect(m.hint.trim(), key).not.toBe('');
      expect(m.ru[0], key).toBe(m.ru[0]?.toLowerCase());
    }
  });
});
