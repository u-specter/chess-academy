import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openProgressStore, type ProgressStore } from '../../../src/progress/store';
import { DEFAULT_RATING } from '../../../src/progress/glicko2';
import { openCard } from '../../../src/progress/revanche';
import type { Attempt, ReviewCard } from '../../../src/progress/types';
import type { Puzzle } from '../../../src/puzzles/types';

let counter = 0;
const opened: ProgressStore[] = [];

async function freshStore(): Promise<ProgressStore> {
  counter += 1;
  const store = await openProgressStore(`test-store-${counter}-${Date.now()}`);
  opened.push(store);
  return store;
}

afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
});

function attempt(over: Partial<Attempt> = {}): Attempt {
  return {
    game: 'chess',
    puzzleId: 'lichess:1',
    context: 'daily',
    day: '2026-05-01',
    at: new Date(2026, 4, 1, 12).getTime(),
    durationMs: 15000,
    outcome: 'clean',
    hintLevel: 0,
    rated: true,
    ...over,
  };
}

const chessPuzzle: Puzzle = {
  id: 'lichess:1',
  game: 'chess',
  fen: '8/8/8/8/8/8/8/8 w - - 0 1',
  moves: ['a1a2', 'a2a3'],
  rating: 1400,
  motif: 'fork',
  themes: ['fork'],
  source: { kind: 'lichess' },
};

function card(): ReviewCard {
  return openCard(chessPuzzle, new Date(2026, 4, 1, 21));
}

async function seed(store: ProgressStore): Promise<void> {
  await store.commit({
    attempt: attempt({ outcome: 'failed', rated: true }),
    card: card(),
    rating: { game: 'chess', value: { rating: 1450, rd: 300, vol: 0.06 } },
    points: 0,
  });
  await store.commit({ attempt: attempt({ game: 'russian', puzzleId: 'gen:russian:x:001' }), points: 10 });
  await store.putRating('russian', { rating: 1520, rd: 320, vol: 0.06 });
}

describe('ProgressStore: основное', () => {
  it('пустая база: рейтинг по умолчанию, ноль очков, пустые списки', async () => {
    const s = await freshStore();
    expect(await s.rating('chess')).toEqual(DEFAULT_RATING);
    expect(await s.points()).toBe(0);
    expect(await s.attempts()).toEqual([]);
    expect(await s.cards()).toEqual([]);
  });

  it('addAttempt присваивает id, attempts фильтрует по игре', async () => {
    const s = await freshStore();
    await s.addAttempt(attempt());
    await s.addAttempt(attempt({ game: 'russian', puzzleId: 'r1' }));
    const all = await s.attempts();
    expect(all).toHaveLength(2);
    expect(all.every((a) => typeof a.id === 'number')).toBe(true);
    expect((await s.attempts('russian')).map((a) => a.puzzleId)).toEqual(['r1']);
  });

  it('putCard заменяет карточку по id, cards фильтрует по игре', async () => {
    const s = await freshStore();
    const c = card();
    await s.putCard(c);
    await s.putCard({ ...c, status: 'cleared' });
    expect(await s.cards('chess')).toEqual([{ ...c, status: 'cleared' }]);
    expect(await s.cards('russian')).toEqual([]);
  });

  it('putRating и addPoints', async () => {
    const s = await freshStore();
    await s.putRating('international', { rating: 1600, rd: 200, vol: 0.06 });
    await s.addPoints(10);
    await s.addPoints(2);
    expect(await s.rating('international')).toEqual({ rating: 1600, rd: 200, vol: 0.06 });
    expect(await s.points()).toBe(12);
  });

  it('commit пишет попытку, карточку, рейтинг и очки', async () => {
    const s = await freshStore();
    await seed(s);
    expect(await s.attempts()).toHaveLength(2);
    expect(await s.cards()).toEqual([card()]);
    expect((await s.rating('chess')).rating).toBe(1450);
    expect(await s.points()).toBe(10);
  });

  it('неудачный commit не оставляет ничего', async () => {
    const s = await freshStore();
    const broken = { ...card(), id: undefined } as unknown as ReviewCard;
    await expect(
      s.commit({ attempt: attempt(), rating: { game: 'chess', value: { rating: 1, rd: 1, vol: 0.06 } }, points: 10, card: broken }),
    ).rejects.toThrow();
    expect(await s.attempts()).toEqual([]);
    expect(await s.cards()).toEqual([]);
    expect(await s.rating('chess')).toEqual(DEFAULT_RATING);
    expect(await s.points()).toBe(0);
  });

  it('commit с неверными очками отвергается целиком', async () => {
    const s = await freshStore();
    await expect(s.commit({ attempt: attempt(), points: Number.NaN })).rejects.toThrow(Error);
    expect(await s.attempts()).toEqual([]);
  });

  it('clear стирает всё', async () => {
    const s = await freshStore();
    await seed(s);
    await s.clear();
    expect(await s.attempts()).toEqual([]);
    expect(await s.cards()).toEqual([]);
    expect(await s.points()).toBe(0);
    expect(await s.rating('russian')).toEqual(DEFAULT_RATING);
  });
});

describe('ProgressStore: экспорт и импорт', () => {
  it('exportFile отдаёт ProgressFile', async () => {
    const s = await freshStore();
    await seed(s);
    const file = await s.exportFile();
    expect(file.format).toBe('chess-academy-progress');
    expect(file.version).toBe(1);
    expect(typeof file.exportedAt).toBe('number');
    expect(file.attempts).toHaveLength(2);
    expect(file.cards).toHaveLength(1);
    expect(Object.keys(file.ratings).sort()).toEqual(['chess', 'russian']);
    expect(file.points).toBe(10);
  });

  it('экспорт → очистка → импорт возвращает то же самое (и через JSON)', async () => {
    const s = await freshStore();
    await seed(s);
    const before = await s.exportFile();
    await s.clear();
    await s.importFile(JSON.parse(JSON.stringify(before)));
    const after = await s.exportFile();
    expect({ ...after, exportedAt: 0 }).toEqual({ ...before, exportedAt: 0 });
    await s.addAttempt(attempt({ puzzleId: 'new' }));
    const ids = (await s.attempts()).map((a) => a.id);
    expect(new Set(ids).size).toBe(3);
  });

  it('импорт попыток без id выдаёт новые id и не теряет ни одной', async () => {
    const s = await freshStore();
    await seed(s);
    const file = await s.exportFile();
    const noIds = { ...file, attempts: file.attempts.map(({ id: _id, ...rest }) => rest) };
    await s.importFile(noIds);
    expect(await s.attempts()).toHaveLength(2);
  });

  it('новая карточка (state New, difficulty 0) проходит проверку', async () => {
    const s = await freshStore();
    const file = await s.exportFile();
    const fresh = { ...card(), fsrs: { ...card().fsrs, state: 0, difficulty: 0, stability: 0, reps: 0, last_review: null } };
    await s.importFile({ ...file, cards: [fresh] });
    expect(await s.cards()).toHaveLength(1);
  });

  it('успешный импорт заменяет весь прогресс', async () => {
    const source = await freshStore();
    await source.addAttempt(attempt({ puzzleId: 'only' }));
    const file = await source.exportFile();
    const target = await freshStore();
    await seed(target);
    await target.importFile(file);
    expect((await target.attempts()).map((a) => a.puzzleId)).toEqual(['only']);
    expect(await target.cards()).toEqual([]);
    expect(await target.points()).toBe(0);
    expect(await target.rating('chess')).toEqual(DEFAULT_RATING);
  });

  async function expectRejected(mutate: (f: Record<string, unknown>) => unknown) {
    const s = await freshStore();
    await seed(s);
    const good = JSON.parse(JSON.stringify(await s.exportFile())) as Record<string, unknown>;
    const before = await s.exportFile();
    const bad = mutate(good);
    const err = await s.importFile(bad).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/[а-яё]/i);
    const after = await s.exportFile();
    expect({ ...after, exportedAt: 0 }).toEqual({ ...before, exportedAt: 0 });
  }

  const arr = (f: Record<string, unknown>, key: string) => f[key] as Record<string, unknown>[];
  const first = (f: Record<string, unknown>, key: string) => arr(f, key)[0] as Record<string, unknown>;

  const fsrsOf = (f: Record<string, unknown>) => first(f, 'cards').fsrs as Record<string, unknown>;
  const withFsrs = (f: Record<string, unknown>, patch: Record<string, unknown>) => ({
    ...f,
    cards: [{ ...first(f, 'cards'), fsrs: { ...fsrsOf(f), ...patch } }],
  });

  const cases: [string, (f: Record<string, unknown>) => unknown][] = [
    ['не объект', () => 'привет'],
    ['null', () => null],
    ['массив', () => []],
    ['чужой формат', (f) => ({ ...f, format: 'other' })],
    ['другая версия', (f) => ({ ...f, version: 2 })],
    ['exportedAt не число', (f) => ({ ...f, exportedAt: 'вчера' })],
    ['attempts не массив', (f) => ({ ...f, attempts: {} })],
    ['cards нет', (f) => ({ ...f, cards: undefined })],
    ['points отрицательные', (f) => ({ ...f, points: -1 })],
    ['points строка', (f) => ({ ...f, points: '10' })],
    ['неизвестная игра в попытке', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), game: 'go' }] })],
    ['неверный outcome', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), outcome: 'win' }] })],
    ['неверный context', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), context: 'tournament' }] })],
    ['hintLevel 4', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), hintLevel: 4 }] })],
    ['day не дата', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), day: '1 мая' }] })],
    ['at NaN', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), at: null }] })],
    ['rated не boolean', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), rated: 'да' }] })],
    ['id дробный', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), id: 1.5 }] })],
    ['повтор id попытки', (f) => ({ ...f, attempts: [first(f, 'attempts'), first(f, 'attempts')] })],
    ['puzzleId пустой', (f) => ({ ...f, attempts: [{ ...first(f, 'attempts'), puzzleId: '' }] })],
    ['карточка без fsrs', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), fsrs: undefined }] })],
    ['fsrs.state 7', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), fsrs: { ...(first(f, 'cards').fsrs as object), state: 7 } }] })],
    ['fsrs.last_review строка', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), fsrs: { ...(first(f, 'cards').fsrs as object), last_review: 'x' } }] })],
    ['status неизвестный', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), status: 'maintenance' }] })],
    ['successDays с мусором', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), successDays: [5] }] })],
    ['history с неверным исходом', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), history: [{ day: '2026-05-02', puzzleId: 'x', outcome: '?' }] }] })],
    ['id карточки не совпадает с игрой и задачей', (f) => ({ ...f, cards: [{ ...first(f, 'cards'), id: 'chess:other' }] })],
    ['рейтинг неизвестной игры', (f) => ({ ...f, ratings: { go: { rating: 1500, rd: 350, vol: 0.06 } } })],
    ['рейтинг с rd = 0', (f) => ({ ...f, ratings: { chess: { rating: 1500, rd: 0, vol: 0.06 } } })],
    ['ratings массив', (f) => ({ ...f, ratings: [] })],
    ['рейтинг с rd > 350', (f) => ({ ...f, ratings: { chess: { rating: 1500, rd: 351, vol: 0.06 } } })],
    ['рейтинг с vol слишком мал', (f) => ({ ...f, ratings: { chess: { rating: 1500, rd: 300, vol: 1e-6 } } })],
    ['рейтинг с vol > 1', (f) => ({ ...f, ratings: { chess: { rating: 1500, rd: 300, vol: 2 } } })],
    ['fsrs.due за пределами Date', (f) => withFsrs(f, { due: 9e15 })],
    ['fsrs.last_review за пределами Date', (f) => withFsrs(f, { last_review: -9e15 })],
    ['fsrs.last_review позже due', (f) => withFsrs(f, { last_review: (fsrsOf(f).due as number) + 1 })],
    ['fsrs.difficulty 0 у повторяемой', (f) => withFsrs(f, { difficulty: 0 })],
    ['fsrs.difficulty 11', (f) => withFsrs(f, { difficulty: 11 })],
    ['fsrs.stability 0 у повторяемой', (f) => withFsrs(f, { stability: 0 })],
    ['fsrs.stability отрицательная', (f) => withFsrs(f, { stability: -1 })],
    ['попытки с id и без id вперемешку', (f) => ({ ...f, attempts: [first(f, 'attempts'), { ...arr(f, 'attempts')[1], id: undefined }] })],
  ];

  it.each(cases)('отвергает: %s — и ничего не меняет', async (_name, mutate) => {
    await expectRejected(mutate);
  });
});
