/** Экран «Библиотека» (веха M8): каталог источников курса, без агента. */
import { expect, test } from '@playwright/test';

test('вкладка «Библиотека»: источники курса, условия и уроки из них', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'Библиотека' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Библиотека');
  await expect(page.getByText('Задание агенту')).toHaveCount(0);

  const shelf = page.getByTestId('library-shelf');
  await expect(shelf.locator('[data-source]')).toHaveCount(7);
  await expect(shelf).toContainText('7 источников');

  // Шахматы идут первыми, общие источники — последними
  const ids = await shelf.locator('[data-source]').evaluateAll((els) => els.map((e) => e.getAttribute('data-source')));
  expect(ids[0]).toBe('src.lichess-puzzles');
  expect(ids.at(-1)).toBe('src.draughts-core');

  const lichess = shelf.locator('[data-source="src.lichess-puzzles"]');
  await expect(lichess).toContainText('Шахматы · база');
  await expect(lichess.getByTestId('source-status')).toHaveText('Подключён');
  await expect(lichess).toContainText('CC0 1.0');
  await expect(lichess.getByRole('link', { name: 'Открыть источник' })).toHaveAttribute('target', '_blank');

  // Жёлтый источник: только идеи, текст не копировался
  const steps = shelf.locator('[data-source="src.chess-steps"]');
  await expect(steps.getByTestId('source-status')).toHaveText('Разобран');
  await expect(steps.getByTestId('source-ideas')).toHaveText('Только идеи');
  await expect(steps).toContainText('Только порядок тем');

  // Служебные пометки из sources.json на экран не попадают
  await expect(shelf).not.toContainText('research/');
  await expect(shelf).not.toContainText('.json');

  // Урок-приёмка из макета (не прошёл проверку) не показан; урок из источника открывается
  await expect(shelf.locator('[data-lesson="chess.T02.mockup"]')).toHaveCount(0);
  const russian = shelf.locator('[data-source="src.minsport-2022"]');
  await russian.locator('[data-lesson="russian.RO3.L1"]').click();
  await expect(page).toHaveURL(/#\/lesson\/russian\.RO3\.L1$/);
  await page.goBack();

  await expect(page.getByTestId('library-shelf').locator('[data-source]')).toHaveCount(7);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByTestId('library-licenses').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Лицензии');
  expect(errors).toEqual([]);
});

test('без сети библиотека открывается', async ({ page, context }) => {
  await page.goto('./#/library');
  await expect(page.getByTestId('library-shelf').locator('[data-source]')).toHaveCount(7);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Библиотека');
  await expect(page.getByTestId('library-shelf').locator('[data-source]')).toHaveCount(7);
  await context.setOffline(false);
});
