import { expect, test, type Page } from '@playwright/test';

// Первый запуск: без отметки о знакомстве (общий конфиг её ставит)
test.use({ storageState: { cookies: [], origins: [] } });

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const tabbar = (page: Page) => page.getByRole('navigation', { name: 'Разделы' });

test('первый запуск: игры, уровень, цель — и «Сегодня» с выбранными играми', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveURL(/#\/welcome/);
  await expect(h1(page)).toHaveText('Во что будем учиться играть?');
  await expect(tabbar(page)).toHaveCount(0);

  const next = page.getByTestId('welcome-next');
  await expect(next).toBeDisabled();
  await page.locator('[data-game="russian"]').click();
  await page.locator('[data-game="chess"]').click();
  await expect(page.locator('[data-game="russian"]')).toHaveAttribute('aria-pressed', 'true');
  await next.click();

  await expect(h1(page)).toHaveText('Правила уже знаете?');
  await expect(h1(page)).toBeFocused();
  const russian = page.getByTestId('welcome-levels').locator('[data-game="russian"]');
  await russian.getByRole('button', { name: /Правила знаю/ }).click();
  await next.click();

  await expect(h1(page)).toHaveText('Цель недели');
  await page.getByRole('button', { name: '3 дня в неделю' }).click();
  await next.click();

  await expect(h1(page)).toHaveText('Всё готово');
  const done = page.getByTestId('welcome-done');
  await expect(done).toContainText('Русские шашки — правила знаю, начну с экзамена');
  await expect(done).toContainText('Шахматы — с правил');
  await expect(done).toContainText('Цель: 3 дня в неделю');
  await expect(page.getByTestId('welcome-install')).toBeVisible();
  await page.getByTestId('welcome-start').click();

  // «Сегодня»: первая выбранная игра, вкладки только выбранных, цель 3 дня, предложение сдать экзамен
  await expect(page).toHaveURL(/game=russian/);
  await expect(h1(page)).toHaveText('Русские шашки: правила');
  await expect(page.getByRole('button', { name: 'Шахматы' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Международные' })).toHaveCount(0);
  await expect(page.getByTestId('today-week')).toContainText('0 из 3 дней');
  await page.getByRole('link', { name: 'Сдать экзамен' }).click();
  await expect(h1(page)).toHaveText('Экзамен: Правила');

  // У шахмат «с нуля» — экзамен не навязываем
  await page.goto('./#/?game=chess');
  await expect(h1(page)).toHaveText('Шахматы: правила');
  await expect(page.getByTestId('today-skip')).toHaveCount(0);

  // Повторный запуск знакомство не показывает
  await page.goto('./');
  await page.reload();
  await expect(h1(page)).toHaveText(/: правила$/);
  await expect(page).not.toHaveURL(/welcome/);
});

test('«Пропустить» ведёт на «Сегодня» со всеми играми и больше не возвращается', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('welcome-skip').click();
  await expect(h1(page)).toHaveText('Шахматы: правила');
  await expect(page.getByRole('button', { name: 'Международные' })).toBeVisible();
  await expect(page.getByTestId('today-week')).toContainText('0 из 5 дней');
  await page.reload();
  await expect(h1(page)).toHaveText('Шахматы: правила');
});

test('знакомство заново из настроек помнит прежний выбор', async ({ page }) => {
  await page.goto('./');
  await page.locator('[data-game="international"]').click();
  await page.getByTestId('welcome-next').click();
  await page.getByTestId('welcome-next').click();
  await page.getByTestId('welcome-next').click();
  await page.getByTestId('welcome-start').click();
  await expect(h1(page)).toHaveText('Международные шашки: правила');
  // Одна игра — вкладок нет
  await expect(page.getByRole('group', { name: 'Игра' })).toHaveCount(0);

  await tabbar(page).getByRole('link', { name: 'Прогресс' }).click();
  await page.getByTestId('open-settings').click();
  await page.getByTestId('welcome-again').click();
  await expect(page.locator('[data-game="international"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-game="chess"]')).toHaveAttribute('aria-pressed', 'false');
});
