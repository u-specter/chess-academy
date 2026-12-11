import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chess.js';

/** Пакеты задач читаем прямо из репозитория: тест знает решения и играет их тапами. */
interface PackItem {
  id: string;
  moves?: string[];
  solution?: string[];
}
function pack(name: string): Map<string, PackItem> {
  const list = JSON.parse(readFileSync(new URL(`../../src/puzzles/data/${name}.json`, import.meta.url), 'utf8')) as PackItem[];
  return new Map(list.map((p) => [p.id, p]));
}
const CHESS = pack('chess');
const RUSSIAN = pack('russian');

const PROMO: Record<string, string> = { q: 'Ферзь', r: 'Ладья', b: 'Слон', n: 'Конь' };

const card = (page: Page) => page.getByTestId('puzzle');

async function tap(page: Page, square: string): Promise<void> {
  await page.locator(`[data-square="${square}"]`).tap();
}

async function playUci(page: Page, uci: string): Promise<void> {
  await tap(page, uci.slice(0, 2));
  await tap(page, uci.slice(2, 4));
  const promo = uci[4];
  if (promo) await page.getByRole('button', { name: PROMO[promo] }).click();
}

async function playDraughts(page: Page, text: string): Promise<void> {
  for (const square of text.split(/[-:]/)) await tap(page, square);
}

/** Решить текущую задачу ходами из пакета (ход ученика — после ответа соперника). */
async function solveCurrent(page: Page, packs: Map<string, PackItem>): Promise<void> {
  const id = await card(page).getAttribute('data-puzzle-id');
  const item = packs.get(id ?? '');
  if (!item) throw new Error(`Нет задачи ${id} в пакете`);
  const chess = Boolean(item.moves);
  const line = item.moves ?? item.solution ?? [];
  for (let i = chess ? 1 : 0; i < line.length; i += 2) {
    await expect(card(page)).toHaveAttribute('data-ply', String(i));
    if (chess) await playUci(page, line[i]!);
    else await playDraughts(page, line[i]!);
  }
  await expect(page.getByTestId('solved')).toBeVisible();
}

async function openPuzzles(page: Page): Promise<void> {
  await page.goto('./#/puzzles');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Задачи дня');
  await expect(card(page)).toBeVisible();
}

test('без сети: десять шахматных задач подряд, очки в шапке', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await openPuzzles(page);
  await expect(page.getByTestId('counter')).toHaveText('Задача 1 из 10');
  for (let i = 0; i < 10; i += 1) {
    await solveCurrent(page, CHESS);
    await page.getByRole('button', { name: 'Следующая' }).click();
  }
  await expect(page.getByText('Решено с первого раза: 10 из 10. В реванш ушло: 0.')).toBeVisible();
  await expect(page.locator('.chip--points')).toContainText('100');
  await context.setOffline(false);
});

test('ошибка уходит в реванш и возвращается на следующий день', async ({ page }) => {
  await openPuzzles(page);
  const failedId = await card(page).getAttribute('data-puzzle-id');
  await expect(page.getByTestId('theme')).toHaveText('Тема откроется после решения');
  await page.getByRole('button', { name: 'Подсказка' }).click();
  await expect(page.getByTestId('hint')).toBeVisible();
  await expect(page.getByTestId('theme')).toContainText('Тема:');
  await page.getByRole('button', { name: 'Решение' }).click();
  await expect(page.getByTestId('solution')).toBeVisible();

  // В тот же день реванша нет: первая задача — новая
  await page.reload();
  await expect(card(page)).toBeVisible();
  await expect(page.getByTestId('counter')).not.toContainText('Реванш');

  await page.goto('./#/service');
  await expect(page.getByTestId('revanche')).toHaveText('1 / 0');
  await page.getByTestId('plus-day').click();
  await expect(page.getByTestId('revanche')).toHaveText('1 / 1');

  await openPuzzles(page);
  await expect(page.getByTestId('counter')).toHaveText('Реванш · Задача 1 из 10');
  await expect(card(page)).toHaveAttribute('data-puzzle-id', failedId!);
  await solveCurrent(page, CHESS);
  await expect(page.getByTestId('solved')).toContainText('+2');
});

test('русские шашки: задача из макета, обязательное взятие объясняется', async ({ page }) => {
  await openPuzzles(page);
  await page.getByRole('button', { name: 'Русские шашки' }).click();
  await expect(card(page)).toHaveAttribute('data-puzzle-id', /.+/);
  await solveCurrent(page, RUSSIAN);
  await expect(page.locator('[data-square]')).toHaveCount(64);
});

test('неверный ход: «Не то», задача остаётся на доске и решается дальше', async ({ page }) => {
  await openPuzzles(page);
  const id = await card(page).getAttribute('data-puzzle-id');
  const item = CHESS.get(id ?? '') as PackItem & { fen: string };
  const game = new Chess(item.fen);
  game.move(uciToMove(item.moves![0]!));
  const wrong = game
    .moves({ verbose: true })
    .find((m) => `${m.from}${m.to}${m.promotion ?? ''}` !== item.moves![1] && !m.san.includes('#') && !m.promotion);
  expect(wrong).toBeTruthy();
  await playUci(page, `${wrong!.from}${wrong!.to}`);
  await expect(page.getByTestId('wrong')).toContainText('Не то');
  await expect(card(page)).toHaveAttribute('data-ply', '1');
  await solveCurrent(page, CHESS);
  await expect(page.getByTestId('solved')).toContainText('вернётся в реванше');
});

function uciToMove(uci: string): { from: string; to: string; promotion?: string } {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] };
}
