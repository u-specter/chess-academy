import { describe, expect, it } from 'vitest';
import { isAllowed, noticesText, packageRoot, shippedPackages } from '../../../scripts/licenses-plugin';

describe('packageRoot', () => {
  it('пакет без области, с областью и вложенная копия', () => {
    expect(packageRoot('/p/node_modules/chess.js/dist/esm/chess.js')).toBe('/p/node_modules/chess.js');
    expect(packageRoot('/p/node_modules/@vue/shared/dist/shared.esm-bundler.js?v=1')).toBe('/p/node_modules/@vue/shared');
    expect(packageRoot('/p/node_modules/a/node_modules/b/index.js')).toBe('/p/node_modules/a/node_modules/b');
    expect(packageRoot('C:\\p\\node_modules\\idb\\build\\index.js')).toBe('C:/p/node_modules/idb');
  });

  it('свой код и виртуальные модули — не пакет', () => {
    expect(packageRoot('/p/src/main.ts')).toBeNull();
    expect(packageRoot('\0vite/preload-helper.js')).toBeNull();
    expect(packageRoot('/p/node_modules/@scope')).toBeNull();
  });
});

describe('shippedPackages', () => {
  const manifests: Record<string, { name: string; version: string; license: unknown }> = {
    '/p/node_modules/vue-router': { name: 'vue-router', version: '5.7.0', license: 'MIT' },
    '/p/node_modules/@fontsource/nunito': { name: '@fontsource/nunito', version: '5.3.1', license: { type: 'OFL-1.1' } },
    '/p/node_modules/odd': { name: 'odd', version: '1.0.0', license: undefined },
  };
  const read = (root: string) => manifests[root] ?? {};

  it('один пакет — одна строка, по имени; лицензия-объект и пустая', () => {
    const list = shippedPackages(
      [
        '/p/node_modules/vue-router/dist/a.js',
        '/p/node_modules/vue-router/dist/b.js',
        '/p/node_modules/@fontsource/nunito/files/nunito-cyrillic-600-normal.woff2',
        '/p/node_modules/odd/index.js',
        '/p/src/main.ts',
      ],
      read,
    );
    expect(list.map(({ name, version, license }) => `${name}@${version} ${license}`)).toEqual([
      '@fontsource/nunito@5.3.1 OFL-1.1',
      'odd@1.0.0 UNKNOWN',
      'vue-router@5.7.0 MIT',
    ]);
    expect(list[0]!.dir).toBe('/p/node_modules/@fontsource/nunito');
  });
});

describe('isAllowed', () => {
  it('белый список и выражения SPDX', () => {
    expect(isAllowed('MIT')).toBe(true);
    expect(isAllowed('(MIT OR GPL-3.0)')).toBe(true);
    expect(isAllowed('MIT AND GPL-3.0')).toBe(false);
    expect(isAllowed('GPL-3.0')).toBe(false);
    expect(isAllowed('UNKNOWN')).toBe(false);
  });
});

describe('noticesText', () => {
  it('шапка из credits, фигуры и тексты пакетов', () => {
    const text = noticesText([{ name: 'idb', version: '8.0.4', license: 'ISC', text: 'ISC License text' }], '# Фигуры\n**BSD** `x`');
    expect(text).toMatch(/^Академия шахмат и шашек — лицензии и источники\n=+/);
    expect(text).toContain('База задач Lichess');
    expect(text).toContain('Шахматные фигуры Cburnett\n' + '='.repeat(72) + '\n\nФигуры\nBSD x');
    expect(text).toContain('idb@8.0.4 — ISC\n' + '='.repeat(72) + '\n\nISC License text');
  });
});
