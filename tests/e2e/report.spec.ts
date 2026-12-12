import { expect, test } from '@playwright/test';

/** Страница «Отчёт проверки»: приёмочные случаи M4 видны владельцу на телефоне. */
test.beforeEach(async ({ page }) => {
  await page.goto('./#/report');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Отчёт проверки');
  await expect(page.getByTestId('total')).toBeVisible();
});

test('урок «Вилка конём» из макета не прошёл: причина — конь теряется', async ({ page }) => {
  const lesson = page.locator('[data-lesson="chess.T02.mockup"]');
  await expect(lesson.locator('.lesson__head .badge')).toHaveText('Не прошла');
  const failed = lesson.locator('article[data-status="failed"]');
  await expect(failed.first()).toBeVisible();
  await expect(failed.first().locator('.check--fail .check__note')).toContainText(/кон/i);
  // Позиция нарисована
  await expect(lesson.locator('article').first().locator('[data-square]')).toHaveCount(64);
});

test('мат по последней горизонтали прошёл проверку', async ({ page }) => {
  const lesson = page.locator('[data-lesson="chess.T06.L1"]');
  await expect(lesson.locator('.lesson__head .badge')).toHaveText('Прошла');
});

test('фильтр «Не прошли» оставляет только упавшие шаги', async ({ page }) => {
  await page.getByRole('button', { name: 'Не прошли' }).click();
  const steps = page.locator('article.step');
  await expect(steps.first()).toBeVisible();
  for (const status of await steps.evaluateAll((els) => els.map((e) => e.getAttribute('data-status')))) {
    expect(status).toBe('failed');
  }
  await expect(page.locator('[data-lesson="chess.T06.L1"]')).toHaveCount(0);
});

test('шашки: доски 8×8 и 10×10 в отчёте', async ({ page }) => {
  await expect(page.locator('[data-lesson="russian.RO3.L1"] article').first().locator('[data-square]')).toHaveCount(64);
  await expect(page.locator('[data-lesson="international.MO3.L1"] article').first().locator('[data-square]')).toHaveCount(100);
});

test('раздел задач Lichess: сводка проверки движком и ссылки на задачи', async ({ page }) => {
  const pack = page.locator('section.pack');
  await expect(pack.getByRole('heading', { name: 'Шахматные задачи Lichess' })).toBeVisible();
  await expect(pack).toContainText('Проверено движком');
  const link = pack.locator('a').first();
  await expect(link).toHaveAttribute('href', /^https:\/\/lichess\.org\/training\/\w+$/);
  await expect(link).toHaveAttribute('rel', 'noopener');
});
