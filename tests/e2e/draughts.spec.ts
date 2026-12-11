import { expect, test, type Page } from '@playwright/test';

const sq = (page: Page, s: string) => page.locator(`[data-square="${s}"]`);
const tap = (page: Page, s: string) => sq(page, s).tap();

async function open(page: Page, game: 'Русские шашки' | 'Международные', mode = 'Задача'): Promise<void> {
  await page.goto('./#/board');
  await page.getByRole('button', { name: game }).click();
  await page.getByRole('group', { name: 'Режим' }).getByRole('button', { name: mode }).click();
}

test('русские: задача из макета по шагам, с «призраком» и объяснением', async ({ page }) => {
  await open(page, 'Русские шашки');
  await expect(page.locator('.cell')).toHaveCount(64);
  await tap(page, 'c3');
  await tap(page, 'b4');
  // бить обязательно: тап по h6 вместо взятия
  await tap(page, 'h6');
  await expect(page.getByTestId('message')).toContainText('Бить обязательно');
  await tap(page, 'a5');
  await tap(page, 'c3');
  // двойной удар по полям: после d4 взятая c3 остаётся «призраком»
  await tap(page, 'b2');
  await tap(page, 'd4');
  await expect(sq(page, 'c3')).toHaveClass(/cell--hit/);
  await expect(sq(page, 'd4').locator('.man--white')).toBeVisible();
  await tap(page, 'f6');
  await expect(page.getByTestId('moves')).toHaveText('1. c3-b4 a5:c3 2. b2:d4:f6');
  await expect(page.getByText('Верно')).toBeVisible();
  await expect(sq(page, 'c3').locator('.man')).toHaveCount(0);
  await expect(sq(page, 'e5').locator('.man')).toHaveCount(0);
});

test('международные: 10×10, тап сразу в конец взятия, запись номерами', async ({ page }) => {
  await open(page, 'Международные');
  await expect(page.locator('.cell')).toHaveCount(100);
  await tap(page, 'c3');
  await tap(page, 'b4');
  await tap(page, 'a5');
  await tap(page, 'c3');
  await tap(page, 'b2');
  await tap(page, 'f6');
  await expect(page.getByTestId('moves')).toHaveText('1. 37-31 26x37 2. 41x23');
  await expect(page.getByText('Верно')).toBeVisible();
});

test('неверный ход в шашечной задаче — «Не то»', async ({ page }) => {
  await open(page, 'Русские шашки');
  await tap(page, 'g1');
  await tap(page, 'h2');
  await expect(page.getByText('Не то')).toBeVisible();
});

test('русская партия: чужая шашка — «Сейчас ход белых», доска влезает в экран', async ({ page }) => {
  await open(page, 'Русские шашки', 'Партия');
  await tap(page, 'b6');
  await expect(page.getByTestId('message')).toHaveText('Сейчас ход белых.');
  await tap(page, 'c3');
  await tap(page, 'd4');
  await expect(page.getByTestId('moves')).toHaveText('1. c3-d4');
  const box = (await page.locator('.frame').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});
