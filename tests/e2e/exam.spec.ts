import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chess.js';

/** Пакеты задач читаем из репозитория: тест знает решения и играет их тапами. */
interface PackItem {
  id: string;
  fen: string;
  moves?: string[];
  solution?: string[];
}
function pack(name: string): Map<string, PackItem> {
  const list = JSON.parse(readFileSync(new URL(`../../src/puzzles/data/${name}.json`, import.meta.url), 'utf8')) as PackItem[];
  return new Map(list.map((p) => [p.id, p]));
}
const PACKS = new Map([...pack('chess'), ...pack('russian'), ...pack('international')]);
const PROMO: Record<string, string> = { q: 'Ферзь', r: 'Ладья', b: 'Слон', n: 'Конь' };

const card = (page: Page) => page.getByTestId('exam-puzzle');

async function tap(page: Page, square: string): Promise<void> {
  await page.locator(`[data-square="${square}"]`).tap();
}

async function playUci(page: Page, uci: string): Promise<void> {
  await tap(page, uci.slice(0, 2));
  await tap(page, uci.slice(2, 4));
  const promo = uci[4];
  if (promo) await page.getByRole('button', { name: PROMO[promo] }).click();
}

async function current(page: Page): Promise<PackItem> {
  const id = await card(page).getAttribute('data-puzzle-id');
  const item = PACKS.get(id ?? '');
  if (!item) throw new Error(`Нет задачи ${id} в пакетах`);
  return item;
}

async function solve(page: Page): Promise<void> {
  const item = await current(page);
  const chess = Boolean(item.moves);
  const line = item.moves ?? item.solution ?? [];
  for (let i = chess ? 1 : 0; i < line.length; i += 2) {
    await expect(card(page)).toHaveAttribute('data-ply', String(i));
    if (chess) await playUci(page, line[i]!);
    else for (const sq of line[i]!.split(/[-:]/)) await tap(page, sq);
  }
  await expect(page.getByTestId('solved')).toBeVisible();
}

/** Неверный ход в шахматной задаче: легальный, не из решения и не мат. */
async function blunder(page: Page): Promise<void> {
  const item = await current(page);
  const game = new Chess(item.fen);
  game.move(item.moves![0]!);
  const wrong = game.moves({ verbose: true }).find((m) => {
    if (m.lan === item.moves![1] || m.promotion) return false;
    const probe = new Chess(game.fen());
    probe.move(m.lan);
    return !probe.isCheckmate();
  });
  if (!wrong) throw new Error('Нет неверного хода');
  await playUci(page, wrong.lan);
  await expect(page.getByTestId('wrong')).toBeVisible();
}

async function next(page: Page): Promise<void> {
  await page.getByTestId('exam-next').click();
}

async function points(page: Page): Promise<string> {
  return (await page.locator('header .chip--points').getAttribute('aria-label')) ?? '';
}

test('русские шашки: экзамен этапа «Правила» сдан, +50 очков, этап засчитан на карте', async ({ page }) => {
  await page.goto('./#/course?game=russian');
  await page.locator('[data-exam="russian.c1.s0"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Экзамен: Правила');
  await expect(page.getByTestId('exam-intro')).toContainText('8 из 10');
  await page.getByTestId('exam-start').click();
  // Без подсказок: кнопок «Подсказка» и «Решение» нет, тема не названа.
  await expect(page.getByRole('button', { name: 'Подсказка' })).toHaveCount(0);
  await expect(page.getByTestId('task')).toHaveText('Ход белых. Найдите верный ход.');

  for (let i = 0; i < 10; i += 1) {
    await expect(page.getByTestId('counter')).toHaveText(`Экзамен · задача ${i + 1} из 10`);
    await expect(page.getByTestId('exam-next')).toBeDisabled();
    await solve(page);
    await next(page);
  }
  const result = page.getByTestId('exam-result');
  await expect(result).toContainText('Экзамен сдан!');
  await expect(result).toContainText('10 из 10');
  await expect.poll(() => points(page)).toMatch(/^50 /);

  await result.getByRole('link', { name: 'К карте курса' }).click();
  await expect(page).toHaveURL(/game=russian/);
  await expect(page.locator('[data-exam="russian.c1.s0"]')).toContainText('сдан: 10 из 10');
  await expect(page.locator('[data-stage="0"]')).toContainText('экзамен сдан');

  // Сданный экзамен второй раз не сдаётся и очков не даёт.
  await page.locator('[data-exam="russian.c1.s0"]').click();
  await expect(page.getByTestId('exam-result')).toContainText('Экзамен сдан');
  await expect(page.getByTestId('exam-start')).toHaveCount(0);
});

test('шахматы: экзамен не сдан, ошибки уходят в реванш, пересдача только завтра', async ({ page }) => {
  await page.goto('./#/exam/chess.c1.s0');
  await page.getByTestId('exam-start').click();
  for (let i = 0; i < 10; i += 1) {
    if (i < 3) await blunder(page);
    else await solve(page);
    await next(page);
  }
  const result = page.getByTestId('exam-result');
  await expect(result).toContainText('Экзамен не сдан');
  await expect(result).toContainText('7 из 10, нужно 8');
  await expect(page.getByTestId('exam-mistakes')).toContainText('В реванш ушли:');
  // Темы показываются только в итоге.
  await expect.poll(() => points(page)).toMatch(/^0 /);

  await page.reload();
  await expect(page.getByTestId('exam-result')).toContainText('Пересдача — завтра');
  await expect(page.getByTestId('exam-start')).toHaveCount(0);

  await page.goto('./#/course');
  await expect(page.locator('[data-exam="chess.c1.s0"]')).toContainText('пересдача завтра');

  // Служебный сдвиг часов на день вперёд — экзамен снова открыт.
  await page.evaluate(() => localStorage.setItem('academy.clockOffsetDays', '1'));
  await page.goto('./#/exam/chess.c1.s0');
  await page.reload();
  await expect(page.getByTestId('exam-intro')).toBeVisible();
});

test('уход посреди экзамена засчитывается как несданный', async ({ page }) => {
  await page.goto('./#/exam/international.c1.s0');
  await page.getByTestId('exam-start').click();
  await solve(page);
  await page.getByRole('link', { name: 'Курс' }).click();
  await expect(page).toHaveURL(/game=international/);
  await expect(page.locator('[data-exam="international.c1.s0"]')).toContainText('пересдача завтра');
});

test('неизвестный экзамен — понятное сообщение', async ({ page }) => {
  await page.goto('./#/exam/chess.c9.s2');
  await expect(page.getByRole('heading', { name: 'Экзамен пока не собрать' })).toBeVisible();
});
