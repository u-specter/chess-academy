/// <reference types="node" />
/** Чтение каталога данных контента (фикстуры и настоящие данные) для тестов конвейера. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const FIXTURE_DATA = join(__dirname, 'data');

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

/** Файлы `*.json` каталога в алфавитном порядке; нет каталога — пусто. */
export function jsonFiles(dir: string): readonly { readonly file: string; readonly data: unknown }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => ({ file, data: readJson(join(dir, file)) }));
}

export function fixture(rel: string): unknown {
  return readJson(join(FIXTURE_DATA, rel));
}
