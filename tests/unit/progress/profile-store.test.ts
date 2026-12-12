import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openProgressStore, type ProgressStore } from '../../../src/progress/store';
import type { Profile } from '../../../src/progress/types';

let counter = 0;
const opened: ProgressStore[] = [];

async function freshStore(): Promise<ProgressStore> {
  const store = await openProgressStore(`profile-store-${++counter}-${Date.now()}`);
  opened.push(store);
  return store;
}

afterEach(() => {
  opened.splice(0).forEach((s) => s.close());
});

const profile: Profile = { games: ['russian', 'chess'], levels: { russian: 'rules', chess: 'new' }, weekGoal: 4, at: 1000 };

describe('ProgressStore: выбор при первом запуске', () => {
  it('нет выбора — null; сохранённый читается и заменяется новым', async () => {
    const s = await freshStore();
    expect(await s.profile()).toBeNull();
    await s.saveProfile(profile);
    expect(await s.profile()).toEqual(profile);
    await s.saveProfile({ ...profile, games: ['international'], levels: {}, weekGoal: 7 });
    expect((await s.profile())?.games).toEqual(['international']);
  });

  it('выбор не путается с экзаменами, уроками и очками', async () => {
    const s = await freshStore();
    await s.saveProfile(profile);
    expect(await s.exams()).toEqual({});
    expect(await s.lessons()).toEqual({});
    expect(await s.points()).toBe(0);
  });

  it('неверный выбор не сохраняется', async () => {
    const s = await freshStore();
    await expect(s.saveProfile({ ...profile, games: [] })).rejects.toThrow(/игру/);
    await expect(s.saveProfile({ ...profile, games: ['chess', 'chess'] })).rejects.toThrow(/повтор/);
    await expect(s.saveProfile({ ...profile, weekGoal: 8 })).rejects.toThrow(/weekGoal/);
    await expect(s.saveProfile({ ...profile, weekGoal: 2.5 })).rejects.toThrow(/weekGoal/);
    await expect(s.saveProfile({ ...profile, games: ['go' as never] })).rejects.toThrow();
    await expect(s.saveProfile({ ...profile, levels: { chess: 'master' as never } })).rejects.toThrow();
    expect(await s.profile()).toBeNull();
  });

  it('экспорт несёт выбор, импорт его возвращает; файл без выбора прежний выбор не стирает', async () => {
    const s = await freshStore();
    await s.saveProfile(profile);
    const file = JSON.parse(JSON.stringify(await s.exportFile()));
    expect(file.profile).toEqual(profile);

    const t = await freshStore();
    await t.importFile(file);
    expect(await t.profile()).toEqual(profile);

    const { profile: _drop, ...old } = file;
    await t.importFile(old);
    expect(await t.profile()).toEqual(profile);

    const u = await freshStore();
    await u.importFile(old);
    expect(await u.profile()).toBeNull();
  });

  it('уровни игр, которых нет в выборе, отбрасываются', async () => {
    const s = await freshStore();
    await s.saveProfile({ ...profile, games: ['chess'], levels: { chess: 'rules', russian: 'rules' } });
    expect((await s.profile())?.levels).toEqual({ chess: 'rules' });
  });

  it('импорт отвергает испорченный выбор', async () => {
    const s = await freshStore();
    const file = JSON.parse(JSON.stringify(await s.exportFile()));
    await expect(s.importFile({ ...file, profile: { ...profile, weekGoal: 0 } })).rejects.toThrow(/weekGoal/);
  });
});
