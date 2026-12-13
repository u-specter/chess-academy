/** Экран «Лицензии» (веха M7, экран 3; 08 §9 п. 2): источники, оформление, библиотеки из сборки, полные тексты. */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const ALLOWED = JSON.parse(readFileSync(new URL('../../scripts/license-allowlist.json', import.meta.url), 'utf8')) as string[];

test('из настроек: источники, оформление, библиотеки и полные тексты', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/settings');
  await page.getByTestId('open-licenses').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Лицензии');

  const content = page.getByTestId('licenses-content');
  await expect(content.locator('[data-credit="lichess-puzzles"]')).toContainText('CC0 1.0');
  await expect(content.locator('[data-credit="rules"]')).toContainText('своими словами');
  await expect(page.getByTestId('licenses-design').locator('[data-credit="cburnett"]')).toContainText('Colin M.L. Burnett');
  await expect(page.getByTestId('licenses-design').locator('[data-credit="nunito"]')).toContainText('Open Font License');
  await expect(page.getByTestId('licenses-outside')).toContainText('Stockfish');

  // Библиотеки — из сборки: без шрифта и сервис-воркера список был бы неполным
  const libs = page.getByTestId('licenses-libraries');
  for (const name of ['chess.js', 'vue-router', '@vue/runtime-core', '@fontsource/nunito', 'idb', 'ts-fsrs', 'workbox-precaching']) {
    await expect(libs.locator(`[data-package="${name}"]`)).toHaveCount(1);
  }
  const licenses = await libs.locator('.lib__license').allTextContents();
  expect(licenses.length).toBeGreaterThan(5);
  for (const l of licenses) expect(ALLOWED, `лицензия ${l}`).toContain(l);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Полные тексты: тот же список пакетов, фигуры и шрифт
  const href = await page.getByTestId('licenses-full').getAttribute('href');
  const full = await (await page.request.get(new URL(href!, page.url()).href)).text();
  expect(full).toContain('Colin M.L. Burnett');
  expect(full).toContain('SIL OPEN FONT LICENSE');
  const names = await libs.locator('[data-package]').evaluateAll((els) => els.map((e) => e.getAttribute('data-package')));
  for (const name of names) expect(full).toContain(`\n${name}@`);
  expect(full).not.toContain('rolldown@');

  await page.getByTestId('licenses-back').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Настройки');
  expect(errors).toEqual([]);
});

test('пакеты сервис-воркера все названы на экране', async ({ page, request }) => {
  await page.goto('./#/licenses');
  const libs = page.getByTestId('licenses-libraries');
  await expect(libs.locator('[data-package]').first()).toBeVisible();
  const listed = await libs.locator('[data-package]').evaluateAll((els) => els.map((e) => e.getAttribute('data-package')));

  const base = new URL('./', page.url()).href;
  const sw = await (await request.get(`${base}sw.js`)).text();
  // sw.js подключает рантайм как «./workbox-<хэш>» — «.js» дописывает загрузчик
  const runtime = /workbox-[0-9a-f]{6,}/.exec(sw)?.[0];
  expect(runtime, 'файл Workbox в sw.js').toBeTruthy();
  const code = await (await request.get(`${base}${runtime}.js`)).text();
  // Модули Workbox помечают себя «workbox:<имя>:<версия>»; версию в метке библиотека не обновляет — сравниваем имена
  const used = [...new Set([...code.matchAll(/workbox:([a-z-]+):/g)].map((m) => `workbox-${m[1]}`))];
  expect(used.length).toBeGreaterThan(0);
  for (const name of used) expect(listed).toContain(name);
});
