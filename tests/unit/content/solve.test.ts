// @vitest-environment node
/// <reference types="node" />
/**
 * Модуль E (CONTRACT.md): V3/V4 на Stockfish и своём переборе шашек.
 * Тесты со Stockfish пропускаются, если движка нет (`describe.skipIf`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { fenFromAlgebraic } from '../../../src/draughts/ui/setup';
import { parseFen } from '../../../src/draughts';
import type { Claim, LessonStep } from '../../../src/content/types';
import {
  hasStockfish,
  openStockfish,
  parseInfoLines,
  type StockfishEngine,
} from '../../../src/content/validate/stockfish';
import {
  checkClaims,
  checkSolution,
  mergeDepthVerdicts,
  studentOk,
  type Engines,
} from '../../../src/content/validate/solve';
import {
  bestMove,
  materialBalance,
  searchRoot,
  SearchBudgetError,
  WIN_THRESHOLD,
} from '../../../src/content/validate/draughts-search';
import { fileURLToPath } from 'node:url';

function step(fen: string, format: 'fen' | 'pdn-fen', lines: readonly (readonly string[])[], claims: readonly Claim[], anyMate = false): LessonStep {
  return {
    n: 1,
    mode: 'example',
    title: 'тест',
    text: 'тест',
    position: { format, value: fen },
    expected: lines.map((line) => ({ line, ...(anyMate ? { acceptAnyMate: true } : {}) })),
    mistakes: [],
    claims,
  };
}

/** «Вилка конём»: design/screens/Lesson.dc.html:138-141, шаг 1 — base + d5 wN, e8 bK, a8 bR, ход белых. */
function forkFen(): string {
  const pieces: Record<string, string> = {
    g1: 'wK', f2: 'wP', g2: 'wP', h2: 'wP', a7: 'bP', f7: 'bP', g7: 'bP', h7: 'bP',
    d5: 'wN', e8: 'bK', a8: 'bR',
  };
  const c = new Chess();
  c.clear();
  for (const [sq, code] of Object.entries(pieces)) {
    const color = code[0] === 'w' ? 'w' : 'b';
    const type = (code[1] ?? 'P').toLowerCase() as 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
    c.put({ type, color }, sq as Parameters<Chess['put']>[1]);
  }
  return c.fen();
}

const BACK_RANK = '6k1/5ppp/8/8/8/8/1q3PPP/3R2K1 w - - 0 1';
const RUSSIAN = fenFromAlgebraic('russian', 'W', ['a1', 'b2', 'c3', 'g1'], ['a5', 'e5', 'h6']);
const INTERNATIONAL = fenFromAlgebraic('international', 'W', ['a1', 'b2', 'c3', 'g1', 'i3'], ['a5', 'e5', 'h8', 'j8']);
const DRAUGHTS_LINE = ['c3-b4', 'a5:c3', 'b2:d4:f6'] as const;
const NO_ENGINE: Engines = { stockfish: null };
const FAKE_UCI = fileURLToPath(new URL('./fixtures-e/fake-uci.mjs', import.meta.url));

/** Движок, который падает на любом вызове: проверка, что до движка дело не дошло. */
const BROKEN: StockfishEngine = {
  name: 'Stockfish 19',
  label: (depth) => `stockfish 19, depth ${depth}, threads 1`,
  analyse: () => Promise.reject(new Error('Stockfish не ответил за 60 с')),
  close: () => Promise.resolve(),
};

describe('stockfish: сбои процесса', () => {
  it('таймаут портит только свою позицию: следующий анализ перезапускает движок', async () => {
    const sf = await openStockfish(process.execPath, { args: [FAKE_UCI], analyseTimeoutMs: 300 });
    try {
      await expect(sf.analyse('HANG', { multipv: 1, depth: 5 })).rejects.toThrow(/не ответил/);
      const lines = await sf.analyse('8/8/8/8/8/8/8/K6k w - - 0 1', { multipv: 1, depth: 5 });
      expect(lines[0]?.move).toBe('e2e4');
    } finally {
      await sf.close();
    }
  });

  it('падение процесса сразу отклоняет ожидание, следующий анализ работает', async () => {
    const sf = await openStockfish(process.execPath, { args: [FAKE_UCI], analyseTimeoutMs: 10_000 });
    try {
      const t = Date.now();
      await expect(sf.analyse('EXIT', { multipv: 1, depth: 5 })).rejects.toThrow(/завершился/);
      expect(Date.now() - t).toBeLessThan(2_000);
      const lines = await sf.analyse('8/8/8/8/8/8/8/K6k w - - 0 1', { multipv: 1, depth: 5 });
      expect(lines[0]?.move).toBe('e2e4');
    } finally {
      await sf.close();
    }
  });
});

describe('studentOk: мат', () => {
  it('мат быстрее лучшего или мат при лучшем мате засчитывается', () => {
    const best = { move: 'a1a8', mate: 3, pv: ['a1a8'] };
    expect(studentOk(best, { move: 'b1b8', mate: 2, pv: ['b1b8'] }, 'b1b8', false)).toBe(true);
    expect(studentOk(best, { move: 'b1b8', mate: 3, pv: ['b1b8'] }, 'b1b8', false)).toBe(true);
    expect(studentOk(best, { move: 'b1b8', mate: 4, pv: ['b1b8'] }, 'b1b8', false)).toBe(false);
    expect(studentOk(best, { move: 'b1b8', mate: 4, pv: ['b1b8'] }, 'b1b8', true)).toBe(true);
    expect(studentOk({ move: 'a1a8', scoreCp: 300, pv: ['a1a8'] }, { move: 'b1b8', mate: 5, pv: ['b1b8'] }, 'b1b8', false)).toBe(true);
  });
});

describe('шашки: глубины и бюджет', () => {
  it('при расхождении глубин решает более глубокий перебор', () => {
    const refute = { result: 'fail' as const, note: 'ход хуже' };
    expect(mergeDepthVerdicts(refute, null, 8, 6).result).toBe('fail');
    const merged = mergeDepthVerdicts(null, refute, 8, 6);
    expect(merged.result).toBe('pass');
    expect(merged.note).toMatch(/на глубине 6/);
  });

  it('перебор сверх бюджета узлов прерывается', () => {
    const pos = parseFen('international', 'W:W31-50:B1-20');
    expect(() => searchRoot(pos, 8, { budget: 1_000 })).toThrow(SearchBudgetError);
  });

  it('бюджет исчерпан → V3 и V4 unverifiable с заметкой', async () => {
    const engines: Engines = { stockfish: null, depths: { draughtsBudget: 1_000 } };
    const s = step('W:W31-50:B1-20', 'pdn-fen', [['32-28']], [{ kind: 'material', side: 'w', atLeast: 1 }]);
    const v3 = await checkSolution(s, 'international', engines);
    expect(v3.result, v3.note).toBe('unverifiable');
    expect(v3.note).toMatch(/бюджет/);
    const v4 = await checkClaims(s, 'international', engines);
    expect(v4.result, v4.note).toBe('unverifiable');
  });
});

describe('material: ничья', () => {
  it('пат после взятия — утверждение не выполнено, движок не нужен', async () => {
    const s = step('k7/2rQ4/1K6/8/8/8/8/8 w - - 0 1', 'fen', [['d7c7']], [{ kind: 'material', side: 'w', atLeast: 5 }]);
    const v4 = await checkClaims(s, 'chess', { stockfish: BROKEN });
    expect(v4.result, v4.note).toBe('fail');
    expect(v4.note).toMatch(/пат/);
  });
});

describe('stockfish: разбор info', () => {
  it('берёт последнюю полную строку на каждую multipv и пропускает границы', () => {
    const lines = parseInfoLines([
      'info depth 5 seldepth 6 multipv 1 score cp 20 nodes 10 pv e2e4 e7e5',
      'info depth 6 seldepth 7 multipv 1 score cp 35 lowerbound nodes 20 pv d2d4',
      'info depth 6 seldepth 7 multipv 1 score cp 30 nodes 30 pv e2e4 c7c5',
      'info depth 6 seldepth 7 multipv 2 score mate -3 nodes 30 pv g1f3',
      'bestmove e2e4',
    ]);
    expect(lines).toEqual([
      { move: 'e2e4', scoreCp: 30, pv: ['e2e4', 'c7c5'] },
      { move: 'g1f3', mate: -3, pv: ['g1f3'] },
    ]);
  });
});

describe('без движка', () => {
  it('шахматные V3/V4 → unverifiable, пустые expected/claims → skip', async () => {
    const s = step(BACK_RANK, 'fen', [['d1d8']], [{ kind: 'mate', moves: 1 }], true);
    expect((await checkSolution(s, 'chess', NO_ENGINE)).result).toBe('unverifiable');
    expect((await checkClaims(s, 'chess', NO_ENGINE)).result).toBe('unverifiable');
    const empty = step(BACK_RANK, 'fen', [], []);
    expect((await checkSolution(empty, 'chess', NO_ENGINE)).result).toBe('skip');
    expect((await checkClaims(empty, 'chess', NO_ENGINE)).result).toBe('skip');
  });
});

describe('перебор шашек', () => {
  it('русская задача макета: лучший ход c3-b4 выигрывает партию', () => {
    const pos = parseFen('russian', RUSSIAN);
    const r = searchRoot(pos, 10);
    expect(r.scores[0]?.score).toBeGreaterThan(WIN_THRESHOLD);
    expect(materialBalance(pos, 'white')).toBe(1);
  });

  it('детерминизм: одинаковые оценки и порядок при повторном переборе', () => {
    const pos = parseFen('international', INTERNATIONAL);
    const a = searchRoot(pos, 8);
    const b = searchRoot(pos, 8);
    expect(b.scores.map((s) => [s.move.from, s.move.to, s.score])).toEqual(a.scores.map((s) => [s.move.from, s.move.to, s.score]));
    expect(b.nodes).toBe(a.nodes);
    expect(bestMove(pos, 8)?.move).toEqual(bestMove(pos, 8)?.move);
  });
});

describe('V3/V4 шашки (без Stockfish)', () => {
  it('русская задача: линия верна, material ≥ 1 проходит; розыгрыш кончается победой белых', async () => {
    // После линии у чёрных одна шашка h6 и единственный ход h6-g5, затем f6:h4 — шашек у чёрных нет.
    const s = step(RUSSIAN, 'pdn-fen', [DRAUGHTS_LINE], [{ kind: 'material', side: 'w', atLeast: 1 }]);
    const v3 = await checkSolution(s, 'russian', NO_ENGINE);
    expect(v3.result, v3.note).toBe('pass');
    expect(v3.by).toMatch(/draughts-search, 8 полуходов/);
    const v4 = await checkClaims(s, 'russian', NO_ENGINE);
    expect(v4.result, v4.note).toBe('pass');
    expect(v4.note).toMatch(/партия выиграна: c3-b4 a5:c3 b2:d4:f6 h6-g5 f6:h4/);
    const black = await checkClaims(step(RUSSIAN, 'pdn-fen', [DRAUGHTS_LINE], [{ kind: 'material', side: 'b', atLeast: 1 }]), 'russian', NO_ENGINE);
    expect(black.result, black.note).toBe('fail');
  });

  it('начальная позиция: material ≥ 1 после первого хода не проходит', async () => {
    const s = step('W:W21-32:B1-12', 'pdn-fen', [['c3-d4']], [{ kind: 'material', side: 'w', atLeast: 1 }]);
    const v4 = await checkClaims(s, 'russian', NO_ENGINE);
    expect(v4.result, v4.note).toBe('fail');
    expect(v4.note).toMatch(/^утверждение «выигрыш ≥ 1» неверно: после c3-d4 /);
  }, 30_000);

  it('русская задача: неверный первый ход → V3 fail', async () => {
    const s = step(RUSSIAN, 'pdn-fen', [['g1-h2']], []);
    const v3 = await checkSolution(s, 'russian', NO_ENGINE);
    expect(v3.result).toBe('fail');
    expect(v3.note).toMatch(/c3-b4/);
  });

  it('международная задача: линия верна, material ≥ 1 (+1 в тихой точке); не тот цвет — fail', async () => {
    const s = step(INTERNATIONAL, 'pdn-fen', [DRAUGHTS_LINE], [{ kind: 'material', side: 'w', atLeast: 1 }]);
    const v3 = await checkSolution(s, 'international', NO_ENGINE);
    expect(v3.result, v3.note).toBe('pass');
    const v4 = await checkClaims(s, 'international', NO_ENGINE);
    expect(v4.result, v4.note).toBe('pass');
    // Тихая точка сразу после удара: у чёрных нет взятий ни сейчас, ни в линии перебора.
    expect(v4.note).toMatch(/^после 37-31 26x37 41x23 итог \+1 \(баланс измерен после 41x23 \(полуход 3\)/);
    const wrongSide = step(INTERNATIONAL, 'pdn-fen', [DRAUGHTS_LINE], [{ kind: 'material', side: 'b', atLeast: 1 }]);
    const v4b = await checkClaims(wrongSide, 'international', NO_ENGINE);
    expect(v4b.result, v4b.note).toBe('fail');
  }, 30_000);
});

describe('нерешённые случаи → unverifiable', () => {
  it('начальная позиция: перебор не различает ходы по материалу', async () => {
    const ru = await checkSolution(step('W:W21-32:B1-12', 'pdn-fen', [['c3-d4']], []), 'russian', NO_ENGINE);
    expect(ru.result, ru.note).toBe('unverifiable');
    expect(ru.note).toMatch(/не различает/);
    const intl = await checkSolution(step('W:W31-50:B1-20', 'pdn-fen', [['32-28']], []), 'international', NO_ENGINE);
    expect(intl.result, intl.note).toBe('unverifiable');
  }, 30_000);

  it('сбой движка — unverifiable, а не fail', async () => {
    const s = step(BACK_RANK, 'fen', [['d1d8']], [{ kind: 'mate', moves: 1 }], true);
    const v3 = await checkSolution(s, 'chess', { stockfish: BROKEN });
    expect(v3.result).toBe('unverifiable');
    expect(v3.note).toMatch(/не ответил/);
    expect((await checkClaims(s, 'chess', { stockfish: BROKEN })).result).toBe('unverifiable');
  });
});

describe.skipIf(!hasStockfish())('Stockfish: V3/V4 шахматы', () => {
  let sf: StockfishEngine;
  let engines: Engines;

  beforeAll(async () => {
    sf = await openStockfish();
    engines = { stockfish: sf };
  });
  afterAll(async () => {
    await sf.close();
  });

  it('приёмка A: «Вилка конём» — выигрыш ≥ 5 неверен (конь теряется), ≥ 2 верен', async () => {
    const fen = forkFen();
    expect(fen).toBe('r3k3/p4ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1');
    const five = step(fen, 'fen', [['d5c7']], [{ kind: 'material', side: 'w', atLeast: 5 }]);
    const r5 = await checkClaims(five, 'chess', engines);
    expect(r5.result, r5.note).toBe('fail');
    expect(r5.note).toMatch(/потеряно: конь/);
    expect(r5.note).toMatch(/итог \+2/);
    expect(r5.note).toMatch(/баланс измерен после 4…Крxa8/);
    const two = step(fen, 'fen', [['d5c7']], [{ kind: 'material', side: 'w', atLeast: 2 }]);
    const r2 = await checkClaims(two, 'chess', engines);
    expect(r2.result, r2.note).toBe('pass');
    expect(r2.by).toMatch(/^stockfish 19, depth 18, threads 1/);
    const v3 = await checkSolution(five, 'chess', engines);
    expect(v3.result, v3.note).toBe('pass');
  }, 120_000);

  it('приёмка B: Лd8# — V3 pass, mate 1 + only-move pass; d1d2 → V3 fail', async () => {
    const s = step(BACK_RANK, 'fen', [['d1d8']], [{ kind: 'mate', moves: 1 }, { kind: 'only-move' }], true);
    const v3 = await checkSolution(s, 'chess', engines);
    expect(v3.result, v3.note).toBe('pass');
    const v4 = await checkClaims(s, 'chess', engines);
    expect(v4.result, v4.note).toBe('pass');
    const wrong = await checkSolution(step(BACK_RANK, 'fen', [['d1d2']], []), 'chess', engines);
    expect(wrong.result).toBe('fail');
    expect(wrong.note).toMatch(/Лd8#/);
  }, 30_000);

  it('mate 1 для хода без мата и only-move для неверного хода → fail', async () => {
    const s = step(BACK_RANK, 'fen', [['d1d2']], [{ kind: 'mate', moves: 1 }, { kind: 'only-move' }]);
    const v4 = await checkClaims(s, 'chess', engines);
    expect(v4.result).toBe('fail');
  }, 30_000);

  it('детерминизм: повторный анализ даёт тот же результат', async () => {
    const fen = forkFen();
    const a = await sf.analyse(fen, { multipv: 3, depth: 14 });
    const b = await sf.analyse(fen, { multipv: 3, depth: 14 });
    expect(b).toEqual(a);
    expect(a.length).toBe(3);
  }, 30_000);

  it('мат на доске: bestmove (none) → пустой список', async () => {
    const lines = await sf.analyse('3R2k1/5ppp/8/8/8/8/1q3PPP/6K1 b - - 1 1', { multipv: 1, depth: 10 });
    expect(lines).toEqual([]);
  });
});
