import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { buildQueue, recordResult, type QueueItem } from '../../../src/progress/service';
import { openProgressStore, type ProgressStore } from '../../../src/progress/store';
import { DEFAULT_RATING, updateRating } from '../../../src/progress/glicko2';
import { openCard } from '../../../src/progress/revanche';
import type { ChessPuzzle, DraughtsPuzzle, Puzzle } from '../../../src/puzzles/types';

let counter = 0;
const opened: ProgressStore[] = [];
async function freshStore(): Promise<ProgressStore> {
  counter += 1;
  const s = await openProgressStore(`test-service-${counter}-${Date.now()}`);
  opened.push(s);
  return s;
}
afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
});

const at = (d: number, h: number, m = 0) => new Date(2026, 4, d, h, m);

function chess(id: string, rating: number, motif = 'fork'): ChessPuzzle {
  return { id, game: 'chess', fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: ['a1a2', 'a2a3'], rating, motif, themes: [motif], source: { kind: 'lichess' } };
}
function russian(id: string, rating: number, motif = 'udar'): DraughtsPuzzle {
  return { id, game: 'russian', fen: 'W:W1:B2', solution: ['a1-b2'], rating, motif, task: 'т', hint: 'п', source: { kind: 'generated' } };
}

const daily = (puzzle: Puzzle): QueueItem => ({ puzzle, context: 'daily' });

async function solve(store: ProgressStore, item: QueueItem, outcome: 'clean' | 'hinted' | 'failed', now: Date) {
  const hintLevel = outcome === 'hinted' ? 1 : outcome === 'failed' ? 3 : 0;
  return recordResult(store, { item, outcome, hintLevel, durationMs: 20000 }, now);
}

describe('recordResult: daily', () => {
  it('первая попытка clean: +10, рейтинг обновлён по задаче с rd 80 (шахматы)', async () => {
    const s = await freshStore();
    const p = chess('c1', 1400);
    const res = await solve(s, daily(p), 'clean', at(1, 12));
    expect(res).toEqual({ points: 10, cleared: false, rated: true });
    expect(await s.points()).toBe(10);
    expect(await s.rating('chess')).toEqual(updateRating(DEFAULT_RATING, [{ rating: 1400, rd: 80, score: 1 }]));
    const [a] = await s.attempts('chess');
    expect(a).toMatchObject({ puzzleId: 'c1', context: 'daily', day: '2026-05-01', outcome: 'clean', hintLevel: 0, rated: true, durationMs: 20000 });
    expect(a?.at).toBe(at(1, 12).getTime());
    expect(await s.cards()).toEqual([]);
  });

  it('шашки: rd задачи 100; hinted — score 1, без очков', async () => {
    const s = await freshStore();
    const res = await solve(s, daily(russian('r1', 1300)), 'hinted', at(1, 12));
    expect(res).toEqual({ points: 0, cleared: false, rated: true });
    expect(await s.rating('russian')).toEqual(updateRating(DEFAULT_RATING, [{ rating: 1300, rd: 100, score: 1 }]));
    expect(await s.rating('chess')).toEqual(DEFAULT_RATING);
  });

  it('failed: score 0 и открывает карточку реванша', async () => {
    const s = await freshStore();
    const t = at(1, 21);
    const res = await solve(s, daily(chess('c1', 1400)), 'failed', t);
    expect(res).toEqual({ points: 0, cleared: false, rated: true });
    expect(await s.rating('chess')).toEqual(updateRating(DEFAULT_RATING, [{ rating: 1400, rd: 80, score: 0 }]));
    expect(await s.cards('chess')).toEqual([openCard(chess('c1', 1400), t)]);
  });

  it('повторная попытка той же задачи не меняет рейтинг и не заводит вторую карточку', async () => {
    const s = await freshStore();
    const p = chess('c1', 1400);
    await solve(s, daily(p), 'failed', at(1, 12));
    const ratingAfterFirst = await s.rating('chess');
    const cardsAfterFirst = await s.cards();
    const res = await solve(s, daily(p), 'failed', at(1, 13));
    expect(res.rated).toBe(false);
    expect(await s.rating('chess')).toEqual(ratingAfterFirst);
    expect(await s.cards()).toEqual(cardsAfterFirst);
    const attempts = await s.attempts();
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.rated).toBe(false);
  });
});

describe('recordResult: revanche', () => {
  async function withCard(failAt: Date) {
    const s = await freshStore();
    const p = chess('c1', 1400);
    await solve(s, daily(p), 'failed', failAt);
    const [card] = await s.cards();
    if (!card) throw new Error('нет карточки');
    return { s, p, card };
  }

  it('успех: +2, рейтинг не трогает; второй успех в другой день: +2 +10, cleared', async () => {
    const { s, p, card } = await withCard(at(1, 21));
    const rating = await s.rating('chess');
    const item: QueueItem = { puzzle: p, context: 'revanche', cardId: card.id };
    const r1 = await solve(s, item, 'clean', at(2, 9));
    expect(r1).toEqual({ points: 2, cleared: false, rated: false });
    const sister = chess('c2', 1450);
    const r2 = await solve(s, { puzzle: sister, context: 'revanche', cardId: card.id }, 'hinted', at(5, 9));
    expect(r2).toEqual({ points: 12, cleared: true, rated: false });
    expect(await s.rating('chess')).toEqual(rating);
    expect(await s.points()).toBe(14);
    const [stored] = await s.cards();
    expect(stored?.status).toBe('cleared');
    expect(stored?.history.map((h) => h.puzzleId)).toEqual(['c1', 'c2']);
    const attempts = await s.attempts();
    expect(attempts.filter((a) => a.context === 'revanche').every((a) => !a.rated)).toBe(true);
  });

  it('первая попытка «сестры» в реванше тоже не трогает рейтинг', async () => {
    const { s, card } = await withCard(at(1, 21));
    const rating = await s.rating('chess');
    const res = await solve(s, { puzzle: chess('never-seen', 1500), context: 'revanche', cardId: card.id }, 'failed', at(2, 9));
    expect(res).toEqual({ points: 0, cleared: false, rated: false });
    expect(await s.rating('chess')).toEqual(rating);
    const [stored] = await s.cards();
    expect(stored?.successDays).toEqual([]);
    expect(stored?.history).toHaveLength(1);
  });

  it('реванш без карточки — понятная ошибка, ничего не записано', async () => {
    const s = await freshStore();
    await expect(solve(s, { puzzle: chess('x', 1400), context: 'revanche', cardId: 'chess:x' }, 'clean', at(1, 9))).rejects.toThrow(/карточк/i);
    await expect(solve(s, { puzzle: chess('x', 1400), context: 'revanche' }, 'clean', at(1, 9))).rejects.toThrow(Error);
    expect(await s.attempts()).toEqual([]);
  });
});

describe('buildQueue', () => {
  const pool: Puzzle[] = [
    ...Array.from({ length: 30 }, (_, i) => chess(`c${String(i).padStart(2, '0')}`, 800 + i * 50, i % 2 === 0 ? 'fork' : 'pin')),
    russian('r1', 1200),
  ];

  it('пустой прогресс: новые задачи около 1500 − 300 своей игры', async () => {
    const s = await freshStore();
    const q = await buildQueue(s, pool, 'chess', at(1, 9), 4);
    expect(q).toHaveLength(4);
    expect(q.every((i) => i.context === 'daily' && i.puzzle.game === 'chess' && i.cardId === undefined)).toBe(true);
    expect(q.every((i) => Math.abs(i.puzzle.rating - 1200) <= 100)).toBe(true);
  });

  it('сначала просроченные реванши этой игры, затем новые, без уже решённых', async () => {
    const s = await freshStore();
    const failed = pool.find((p) => p.id === 'c08');
    if (!failed) throw new Error('нет задачи');
    await solve(s, daily(failed), 'failed', at(1, 21));
    await solve(s, daily(russian('r1', 1200)), 'failed', at(1, 21));
    const notYet = await buildQueue(s, pool, 'chess', at(1, 23), 3);
    expect(notYet.every((i) => i.context === 'daily')).toBe(true);
    expect(notYet.map((i) => i.puzzle.id)).not.toContain('c08');

    const q = await buildQueue(s, pool, 'chess', at(2, 9), 3);
    expect(q[0]).toEqual({ puzzle: failed, context: 'revanche', cardId: 'chess:c08' });
    expect(q.slice(1).every((i) => i.context === 'daily' && i.puzzle.game === 'chess')).toBe(true);
    expect(q).toHaveLength(3);
    expect(new Set(q.map((i) => i.puzzle.id)).size).toBe(3);
  });

  it('новые задачи растут вместе с рейтингом', async () => {
    const s = await freshStore();
    await s.putRating('chess', { rating: 2000, rd: 100, vol: 0.06 });
    const q = await buildQueue(s, pool, 'chess', at(1, 9), 2);
    expect(q.every((i) => Math.abs(i.puzzle.rating - 1700) <= 50)).toBe(true);
  });

  it('реваншей в очереди не больше 10, две сестры не совпадают', async () => {
    const s = await freshStore();
    const many = Array.from({ length: 12 }, (_, i) => chess(`f${String(i).padStart(2, '0')}`, 1000 + i, 'fork'));
    for (const p of many) await solve(s, daily(p), 'failed', at(1, 12));
    const q1 = await buildQueue(s, many, 'chess', at(2, 9), 20);
    expect(q1.filter((i) => i.context === 'revanche')).toHaveLength(10);
    expect(q1).toHaveLength(10);
  });

  it('лимит 10 реваншей — на день: после 10 сегодняшних реваншей новых в очереди нет', async () => {
    const s = await freshStore();
    const many = Array.from({ length: 14 }, (_, i) => chess(`f${String(i).padStart(2, '0')}`, 1000 + i * 10, i % 2 ? 'fork' : 'pin'));
    for (const p of many) await solve(s, daily(p), 'failed', at(1, 12));
    const first = await buildQueue(s, many, 'chess', at(2, 9), 10);
    expect(first.filter((i) => i.context === 'revanche')).toHaveLength(10);
    for (const item of first) await solve(s, item, 'failed', at(2, 10));
    const second = await buildQueue(s, many, 'chess', at(2, 11), 10);
    expect(second.filter((i) => i.context === 'revanche')).toEqual([]);
    const tomorrow = await buildQueue(s, many, 'chess', at(3, 9), 10);
    expect(tomorrow.filter((i) => i.context === 'revanche')).toHaveLength(10);
  });

  it('частично сделанные сегодня реванши уменьшают остаток лимита', async () => {
    const s = await freshStore();
    const many = Array.from({ length: 14 }, (_, i) => chess(`g${String(i).padStart(2, '0')}`, 1000 + i * 10, 'fork'));
    for (const p of many) await solve(s, daily(p), 'failed', at(1, 12));
    const first = await buildQueue(s, many, 'chess', at(2, 9), 10);
    for (const item of first.slice(0, 4)) await solve(s, item, 'clean', at(2, 10));
    const second = await buildQueue(s, many, 'chess', at(2, 11), 10);
    expect(second.filter((i) => i.context === 'revanche')).toHaveLength(6);
  });

  it('карточка без задачи в пуле не занимает место реванша', async () => {
    const s = await freshStore();
    const gone = chess('gone', 1200, 'pin');
    const kept = chess('kept', 1200, 'fork');
    await solve(s, daily(gone), 'failed', at(1, 9));
    await solve(s, daily(kept), 'failed', at(1, 12));
    const q = await buildQueue(s, [kept], 'chess', at(2, 9), 1);
    expect(q).toEqual([{ puzzle: kept, context: 'revanche', cardId: 'chess:kept' }]);
  });

  it('сёстры для разных карточек не повторяются в одной очереди', async () => {
    const s = await freshStore();
    const a = chess('a', 1200, 'fork');
    const b = chess('b', 1210, 'fork');
    const sisters = [chess('s1', 1205, 'fork'), chess('s2', 1300, 'fork')];
    await solve(s, daily(a), 'failed', at(1, 12));
    await solve(s, daily(b), 'failed', at(1, 12));
    for (const p of [a, b]) {
      await solve(s, { puzzle: p, context: 'revanche', cardId: `chess:${p.id}` }, 'clean', at(2, 12));
    }
    const q = await buildQueue(s, [a, b, ...sisters], 'chess', at(20, 9), 2);
    expect(q.map((i) => i.context)).toEqual(['revanche', 'revanche']);
    expect(new Set(q.map((i) => i.puzzle.id)).size).toBe(2);
    expect(q.every((i) => i.puzzle.id.startsWith('s'))).toBe(true);
  });
});
