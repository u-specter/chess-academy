import { expect, test, type Page } from '@playwright/test';

const sq = (page: Page, s: string) => page.locator(`[data-square="${s}"]`);

async function tap(page: Page, s: string): Promise<void> {
  await sq(page, s).tap();
}

async function drag(page: Page, from: string, to: string): Promise<void> {
  const a = (await sq(page, from).boundingBox())!;
  const b = (await sq(page, to).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 - 30, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./#/board');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Доска');
});

test('задача из макета: Лd8# тапами, запись по-русски, мат', async ({ page }) => {
  await expect(sq(page, 'd1').locator('[data-piece="wR"]')).toBeVisible();
  await tap(page, 'd1');
  await expect(sq(page, 'd8')).toHaveClass(/cell--go/);
  await tap(page, 'd8');
  await expect(page.getByTestId('moves')).toHaveText('1. Лd8#');
  await expect(page.getByText('Верно')).toBeVisible();
  await expect(page.locator('.counter')).toHaveText('Мат');
  await expect(sq(page, 'g8')).toHaveClass(/cell--hit/);
});

test('неверный ход в задаче — «Не то», затем «Сначала»', async ({ page }) => {
  await tap(page, 'd1');
  await tap(page, 'd2');
  await expect(page.getByText('Не то')).toBeVisible();
  await page.getByRole('button', { name: 'Сначала' }).click();
  await expect(sq(page, 'd1').locator('[data-piece="wR"]')).toBeVisible();
  await expect(page.getByTestId('moves')).toHaveCount(0);
});

test('нелегальный ход отклоняется', async ({ page }) => {
  await tap(page, 'd1');
  await tap(page, 'e2');
  await expect(page.getByTestId('moves')).toHaveCount(0);
  await expect(sq(page, 'd1').locator('[data-piece="wR"]')).toBeVisible();
  // пешка не ходит назад
  await page.getByRole('button', { name: 'Партия' }).click();
  await drag(page, 'e2', 'e1');
  await expect(page.getByTestId('moves')).toHaveCount(0);
});

test('партия перетаскиванием: 1. e4 e5 2. Кf3', async ({ page }) => {
  await page.getByRole('button', { name: 'Партия' }).click();
  await drag(page, 'e2', 'e4');
  await drag(page, 'e7', 'e5');
  await drag(page, 'g1', 'f3');
  await expect(page.getByTestId('moves')).toHaveText('1. e4 e5 2. Кf3');
  await expect(page.locator('.counter')).toHaveText('Ход чёрных');
});

test('превращение: выбор фигуры в своём окне', async ({ page }) => {
  await page.getByRole('button', { name: 'Превращение' }).click();
  await tap(page, 'e7');
  await tap(page, 'e8');
  const dialog = page.getByRole('dialog', { name: 'Во что превратить пешку?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Конь' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('moves')).toHaveText('1. e8К');
  await expect(sq(page, 'e8').locator('[data-piece="wN"]')).toBeVisible();
});

test('отмена превращения оставляет пешку на месте', async ({ page }) => {
  await page.getByRole('button', { name: 'Превращение' }).click();
  await tap(page, 'e7');
  await tap(page, 'e8');
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(sq(page, 'e7').locator('[data-piece="wP"]')).toBeVisible();
  await expect(page.getByTestId('moves')).toHaveCount(0);
});

test('доска помещается на телефоне, темы переключаются', async ({ page }) => {
  const box = (await page.locator('.frame').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Синяя' }).click();
  await expect(page.locator('.frame')).toHaveClass(/board-theme--blue/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
