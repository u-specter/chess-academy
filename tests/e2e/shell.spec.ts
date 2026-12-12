import { expect, test, type Page } from '@playwright/test';

const SECTIONS = ['Сегодня', 'Курс', 'Задачи', 'Библиотека', 'Прогресс'];

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('шапка и вкладки', () => {
  test('шапка в одну строку, счётчики без выдуманных цифр, вкладки внизу', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.logo')).toHaveText('Академия');
    const header = await page.locator('header').boundingBox();
    expect(header!.height).toBeLessThan(80);
    await expect(page.getByLabel('Серия: 0 дней подряд', { exact: true })).toBeVisible();
    await expect(page.getByLabel('0 очков', { exact: true })).toBeVisible();
    const tabbar = page.getByRole('navigation', { name: 'Разделы' });
    for (const label of SECTIONS) await expect(tabbar.getByRole('link', { name: label })).toBeVisible();
    const tb = await tabbar.boundingBox();
    expect(Math.round(tb!.y + tb!.height)).toBe(844);
    await noHorizontalScroll(page);
  });

  test('переключает разделы, активная вкладка подсвечена', async ({ page }) => {
    await page.goto('./');
    const tabbar = page.getByRole('navigation', { name: 'Разделы' });
    for (const label of SECTIONS.slice(1)) {
      await tabbar.getByRole('link', { name: label }).click();
      // Заголовок экрана содержит название вкладки («Задачи дня», «Карта курса» — как в макетах)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(label, 'i'));
      await expect(tabbar.getByRole('link', { name: label })).toHaveClass(/tab--active/);
      await noHorizontalScroll(page);
    }
  });

  test('шрифт Nunito грузится из приложения, а не из Google', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost:4173')) external.push(r.url());
    });
    await page.goto('./');
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() => document.fonts.check('900 17px Nunito', 'Академия'));
    expect(loaded).toBe(true);
    expect(external).toEqual([]);
  });
});

test('открывается без сети после первого визита', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.logo')).toHaveText('Академия');
  await page.goto('./#/course');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Карта курса');
  await context.setOffline(false);
});

test('служебная страница показывает состояние хранилища', async ({ page }) => {
  await page.goto('./#/service');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Служебное');
  await expect(page.getByText('Данные защищены от удаления')).toBeVisible();
  await expect(page.getByText('0.1.0')).toBeVisible();
});

test('манифест для установки на телефон', async ({ request }) => {
  const res = await request.get('./manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.name).toBe('Академия шахмат и шашек');
  expect(m.display).toBe('standalone');
  expect(m.lang).toBe('ru');
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
});
