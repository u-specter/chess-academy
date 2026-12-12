import { expect, test, type Page } from '@playwright/test';

const banner = (page: Page) => page.getByTestId('today-banner');

function cardCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('academy');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('cards').objectStore('cards').count();
          req.onsuccess = () => {
            resolve(req.result);
            db.close();
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

test('новичок: этап «Правила», тема «сейчас» на экране, задачи дня и цель недели с нуля', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Шахматы: правила');
  await expect(banner(page)).toContainText('Круг 1 · вводный этап');

  // Путь прокручен к теме «сейчас»: кнопка «Начать» видна над панелью вкладок
  const start = page.locator('[data-now] a.btn');
  await expect(start).toBeInViewport();
  const lesson = await start.getAttribute('data-lesson');
  expect(lesson).toBeTruthy();
  await expect(page.locator('[data-exam="chess.c1.s0"]')).toContainText('10 задач');

  await expect(page.getByTestId('today-daily')).toContainText('10 задач, до +100 очков');
  await expect(page.getByLabel('Решено сегодня: 0 из 10')).toBeVisible();
  await expect(page.getByTestId('today-revanche')).toHaveCount(0);
  await expect(page.getByTestId('today-week')).toContainText('0 из 5 дней');

  await start.click();
  await expect(page).toHaveURL(new RegExp(`#/lesson/${lesson!.replace(/\./g, '\\.')}`));
});

test('вкладка игры меняет путь и ведёт на её экзамен', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Русские шашки' }).click();
  await expect(page).toHaveURL(/game=russian/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Русские шашки: правила');
  await page.locator('[data-exam="russian.c1.s0"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Экзамен: Правила');
});

test('задача с ошибкой: день засчитан, реванш ждёт завтра, «Сегодня» помнит игру', async ({ page }) => {
  await page.goto('./#/?game=russian');
  await page.getByTestId('today-daily-go').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Задачи дня');
  await expect(page.getByTestId('puzzle')).toBeVisible();
  await page.getByRole('button', { name: 'Подсказка' }).click();
  await page.getByRole('button', { name: 'Решение' }).click();
  await expect(page.getByTestId('solution')).toBeVisible();
  await expect.poll(() => cardCount(page)).toBe(1);

  // Без ?game — игра, в которой занимались последней
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Русские шашки: правила');
  await expect(page.getByLabel('Решено сегодня: 1 из 10')).toBeVisible();
  await expect(page.getByTestId('today-revanche')).toContainText('Реванш на сегодня отыгран');
  await expect(page.getByTestId('today-revanche')).toContainText('1 ошибка вернётся позже');
  await expect(page.getByTestId('today-week')).toContainText('1 из 5 дней');
  await expect(page.getByLabel('Серия: 1 день подряд')).toBeVisible();

  // Назавтра ошибка ждёт реванша
  await page.goto('./#/service');
  await page.getByTestId('plus-day').click();
  await expect(page.getByTestId('revanche')).toHaveText('1 / 1');
  await page.goto('./#/');
  await expect(page.getByTestId('today-revanche')).toContainText('1 ошибка ждёт реванша');
  await expect(page.getByLabel('Решено сегодня: 0 из 10')).toBeVisible();
  await page.getByRole('link', { name: 'Отыграться' }).click();
  await expect(page.getByTestId('counter')).toHaveText('Реванш · Задача 1 из 10');
});
