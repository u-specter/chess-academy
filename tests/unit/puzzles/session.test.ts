import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { mount } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChessRun, DraughtsRun } from '../../../src/puzzles/runner';
import { legalMoves, moveToText } from '../../../src/draughts/index';

type Session = ReturnType<typeof import('../../../src/views/puzzles/usePuzzleSession').usePuzzleSession>;

/** Свежая база и свежие модули на каждый тест: хранилище прогресса — одиночка. */
async function setup() {
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  const { usePuzzleSession } = await import('../../../src/views/puzzles/usePuzzleSession');
  const { progressStore } = await import('../../../src/lib/progress');
  let session!: Session;
  const wrapper = mount(defineComponent({ setup: () => ((session = usePuzzleSession()), () => null) }));
  return { session, wrapper, store: await progressStore() };
}

async function waitReady(s: Session): Promise<void> {
  await vi.waitFor(() => expect(s.status.value).toBe('ready'), { timeout: 5000 });
}

/** Сделать ожидаемый ход ученика в текущей задаче. */
function playExpected(s: Session): void {
  const run = s.run.value!;
  if (run.game === 'chess') {
    const r = run as ChessRun;
    s.onChessPlayed(r.position.playUci(r.puzzle.moves[r.ply]!)!);
  } else {
    const r = run as DraughtsRun;
    const text = r.puzzle.solution[r.ply]!;
    s.onDraughtsPlayed(legalMoves(r.position).find((m) => moveToText(r.position.variant, m, 'algebraic') === text)!);
  }
}

/** «Следующая» после паузы длиннее защиты от двойного тапа. */
async function nextLater(s: Session): Promise<void> {
  await s.next();
}

async function solve(s: Session): Promise<void> {
  while (!s.run.value!.done) {
    await vi.waitFor(() => expect(s.replying.value).toBe(false), { timeout: 2000 });
    playExpected(s);
  }
  await s.settled();
}

/** Любой легальный ход ученика, кроме ожидаемого (и не мат). */
function playWrong(s: Session): void {
  const r = s.run.value as ChessRun;
  for (const from of Object.keys(r.position.pieces())) {
    for (const to of r.position.targets(from as never)) {
      const m = r.position.play(from as never, to, 'q');
      if (m && m.uci !== r.puzzle.moves[r.ply] && !m.position.isCheckmate()) {
        s.onChessPlayed(m);
        return;
      }
    }
  }
  throw new Error('нет неверного хода');
}

describe('сессия задач', () => {
  beforeEach(() => vi.useRealTimers());

  it('чистое решение: +10 очков, попытка clean', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    await solve(s);
    expect(s.recorded.value).toMatchObject({ outcome: 'clean', points: 10 });
    expect(await store.points()).toBe(10);
  });

  it('неверный ход записывается сразу — уход на другую вкладку его не теряет', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    const id = s.item.value!.puzzle.id;
    playWrong(s);
    expect(s.wrongText.value).not.toBe('');
    await s.select('russian');
    await waitReady(s);
    const attempts = await store.attempts('chess');
    expect(attempts.map((a) => [a.puzzleId, a.outcome])).toEqual([[id, 'failed']]);
    expect((await store.cards('chess')).map((c) => c.originPuzzleId)).toEqual([id]);
  });

  it('ошибка, потом решение — одна запись failed, без очков', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    playWrong(s);
    await solve(s);
    expect(await store.attempts('chess')).toHaveLength(1);
    expect(s.recorded.value?.outcome).toBe('failed');
    expect(await store.points()).toBe(0);
  });

  it('подсказка и решение — hinted, без очков и без реванша', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    s.hint();
    await solve(s);
    expect(s.recorded.value?.outcome).toBe('hinted');
    expect(await store.points()).toBe(0);
    expect(await store.cards('chess')).toHaveLength(0);
  });

  it('подсказка и уход к следующей — провал и реванш', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    s.hint();
    s.hint();
    expect(s.hintLevel.value).toBe(2);
    await s.next();
    await s.settled();
    expect((await store.attempts('chess')).map((a) => a.outcome)).toEqual(['failed']);
    expect(await store.cards('chess')).toHaveLength(1);
  });

  it('подсказка и уход с экрана — тоже провал', async () => {
    const { session: s, store, wrapper } = await setup();
    await s.select('chess');
    await waitReady(s);
    s.hint();
    wrapper.unmount();
    await s.settled();
    expect((await store.attempts('chess')).map((a) => a.outcome)).toEqual(['failed']);
  });

  it('решение и быстрый переход: итог первой задачи не попадает на вторую', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    s.showSolution();
    await s.next();
    expect(s.index.value).toBe(1);
    await s.settled();
    expect(s.recorded.value).toBeNull();
    s.showSolution();
    await s.settled();
    expect(await store.attempts('chess')).toHaveLength(2);
    expect(s.results.value).toEqual(['failed', 'failed']);
  });

  it('решение во время ответа соперника начинается с хода ученика', async () => {
    const { session: s } = await setup();
    await s.select('chess');
    await waitReady(s);
    // Ищем задачу, где у ученика больше одного хода
    while ((s.run.value as ChessRun).puzzle.moves.length < 4) await nextLater(s);
    playExpected(s);
    expect(s.replying.value).toBe(true);
    s.showSolution();
    expect(s.replying.value).toBe(false);
    expect(s.run.value!.ply % 2).toBe(1);
  });

  it('быстрое переключение игр: остаётся очередь последней выбранной', async () => {
    const { session: s } = await setup();
    const first = s.select('chess');
    const second = s.select('international');
    await Promise.all([first, second]);
    await waitReady(s);
    expect(s.game.value).toBe('international');
    expect(s.item.value!.puzzle.game).toBe('international');
  });

  it('подсказка, приложение свёрнуто и снова открыто, задача решена — hinted, не провал', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    s.hint();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    await solve(s);
    expect((await store.attempts('chess')).map((a) => a.outcome)).toEqual(['hinted']);
    expect(await store.cards('chess')).toHaveLength(0);
  });

  it('закрытие страницы после подсказки — провал', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    s.hint();
    window.dispatchEvent(new Event('pagehide'));
    await s.settled();
    expect((await store.attempts('chess')).map((a) => a.outcome)).toEqual(['failed']);
  });

  it('ошибка записи видна и после перехода к следующей задаче', async () => {
    const { session: s, store } = await setup();
    await s.select('chess');
    await waitReady(s);
    vi.spyOn(store, 'commit').mockRejectedValue(new Error('диск полон'));
    s.hint();
    await s.next();
    await s.settled();
    expect(s.index.value).toBe(1);
    expect(s.saveError.value).toContain('диск полон');
  });

  it('подсказка убирает старое «Не то»', async () => {
    const { session: s } = await setup();
    await s.select('chess');
    await waitReady(s);
    playWrong(s);
    s.hint();
    expect(s.wrongText.value).toBe('');
  });
});
