import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, describe, expect, it } from 'vitest';
import { openProgressStore, type ProgressStore } from '../../../src/progress/store';

let counter = 0;
const opened: ProgressStore[] = [];

async function freshStore(name = `lessons-store-${++counter}-${Date.now()}`): Promise<ProgressStore> {
  const store = await openProgressStore(name);
  opened.push(store);
  return store;
}

afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
});

describe('ProgressStore: пройденные уроки', () => {
  it('первое прохождение отмечает урок и даёт очки', async () => {
    const s = await freshStore();
    expect(await s.completeLesson('chess.T06.L1', 20, 1000)).toBe(true);
    expect(await s.points()).toBe(20);
    expect(await s.lessons()).toEqual({ 'chess.T06.L1': 1000 });
  });

  it('повтор урока ничего не даёт и не меняет дату', async () => {
    const s = await freshStore();
    await s.completeLesson('chess.T06.L1', 20, 1000);
    expect(await s.completeLesson('chess.T06.L1', 20, 2000)).toBe(false);
    expect(await s.points()).toBe(20);
    expect(await s.lessons()).toEqual({ 'chess.T06.L1': 1000 });
  });

  it('два одновременных вызова (двойной тап) дают очки один раз', async () => {
    const s = await freshStore();
    const results = await Promise.all([s.completeLesson('russian.RO3.L1', 20, 1), s.completeLesson('russian.RO3.L1', 20, 2)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await s.points()).toBe(20);
  });

  it('очки урока не путаются с ключом очков', async () => {
    const s = await freshStore();
    await s.addPoints(7);
    await s.completeLesson('chess.R05.L1', 20, 5);
    expect(await s.points()).toBe(27);
    expect(Object.keys(await s.lessons())).toEqual(['chess.R05.L1']);
  });

  it('неверные очки отвергаются, урок не отмечается', async () => {
    const s = await freshStore();
    await expect(s.completeLesson('chess.T06.L1', Number.NaN, 1)).rejects.toThrow();
    expect(await s.lessons()).toEqual({});
  });

  it('экспорт несёт уроки, импорт их возвращает', async () => {
    const s = await freshStore();
    await s.completeLesson('chess.T06.L1', 20, 1000);
    const file = JSON.parse(JSON.stringify(await s.exportFile()));
    expect(file.lessons).toEqual({ 'chess.T06.L1': 1000 });
    await s.clear();
    expect(await s.lessons()).toEqual({});
    await s.importFile(file);
    expect(await s.lessons()).toEqual({ 'chess.T06.L1': 1000 });
    expect(await s.points()).toBe(20);
  });

  it('файл до вехи M5 (без lessons) импортируется', async () => {
    const s = await freshStore();
    const file = await s.exportFile();
    const { lessons: _drop, ...old } = file;
    await s.completeLesson('chess.T06.L1', 20, 1);
    await s.importFile(old);
    expect(await s.lessons()).toEqual({});
  });

  it('импорт с битым id урока отвергается', async () => {
    const s = await freshStore();
    const file = await s.exportFile();
    await expect(s.importFile({ ...file, lessons: { 'не урок': 1 } })).rejects.toThrow(/lessons/);
    await expect(s.importFile({ ...file, lessons: { 'chess.T06.L1': 'вчера' } })).rejects.toThrow(/lessons/);
  });

  it('база версии 1 с прогрессом открывается без потерь', async () => {
    const name = `lessons-v1-${Date.now()}`;
    const first = await freshStore(name);
    await first.addPoints(30);
    first.close();
    opened.splice(opened.indexOf(first), 1);
    const db = await openDB(name);
    expect(db.version).toBe(1);
    db.close();
    const again = await freshStore(name);
    expect(await again.points()).toBe(30);
    expect(await again.completeLesson('chess.T06.L1', 20, 1)).toBe(true);
    expect(await again.points()).toBe(50);
  });
});
