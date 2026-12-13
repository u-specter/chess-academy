import { describe, expect, it } from 'vitest';
import { packageRole } from '../../../src/licenses/credits';
import { loadPackages, parsePackages } from '../../../src/licenses/packages';

const response = (body: string, status = 200) => new Response(body, { status });

describe('список библиотек', () => {
  it('разбирает licenses.json', () => {
    expect(parsePackages([{ name: 'idb', version: '8.0.4', license: 'ISC', extra: 1 }])).toEqual([
      { name: 'idb', version: '8.0.4', license: 'ISC' },
    ]);
  });

  it('повреждённый файл — ошибка', () => {
    expect(() => parsePackages({})).toThrow('повреждён');
    expect(() => parsePackages([{ name: 'idb', version: 8 }])).toThrow('запись 1');
  });

  it('без сборки сервер отдаёт index.html — понятная ошибка', async () => {
    await expect(loadPackages(async () => response('<!DOCTYPE html>'))).rejects.toThrow('только в собранном приложении');
    await expect(loadPackages(async () => response('', 404))).rejects.toThrow('не найден (404)');
  });

  it('загружает список', async () => {
    const list = await loadPackages(async () => response(JSON.stringify([{ name: 'vue-router', version: '5.7.0', license: 'MIT' }])));
    expect(list).toHaveLength(1);
  });

  it('назначение пакета по имени', () => {
    expect(packageRole('@vue/runtime-core')).toBe('Vue — интерфейс');
    expect(packageRole('workbox-precaching')).toBe('работа без сети');
    expect(packageRole('chess.js')).toBe('правила шахмат');
    expect(packageRole('неизвестный')).toBe('');
  });
});
