/**
 * Итоговая проверка вехи M6 (research/PLAN.md): новичок проходит знакомство, видит путь, открывает урок,
 * сдаёт экзамен этапа 0 и открывает следующую тему. Один сквозной сценарий по шахматам — у них после
 * «Правил» есть «Тактика» с уроками.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Новичок: без отметки о знакомстве (общий конфиг её ставит)
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

const data = (path: string): unknown => JSON.parse(readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8'));

interface LessonStep {
  n: number;
  expected: { line: string[] }[];
}
interface PackItem {
  id: string;
  moves: string[];
}
const PACK = new Map((data('puzzles/data/chess.json') as PackItem[]).map((p) => [p.id, p]));
const PROMO: Record<string, string> = { q: 'Ферзь', r: 'Ладья', b: 'Слон', n: 'Конь' };

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

async function playUci(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).tap();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).tap();
  const promo = uci[4];
  if (promo) await page.getByRole('button', { name: PROMO[promo] }).click();
}

/** Урок по первой линии каждого шага. */
async function playLesson(page: Page, id: string): Promise<void> {
  const { steps } = data(`content/data/lessons/${id}.json`) as { steps: LessonStep[] };
  for (const [i, step] of steps.entries()) {
    await expect(page.getByTestId('step')).toHaveAttribute('data-step', String(step.n));
    const line = step.expected[0]?.line ?? [];
    for (let k = 0; k < line.length; k += 2) {
      await expect(page.getByTestId('step')).toHaveAttribute('data-ply', String(k));
      await playUci(page, line[k]!);
    }
    await expect(page.getByTestId('solved')).toBeVisible();
    if (i < steps.length - 1) await page.getByRole('button', { name: 'Дальше' }).click();
  }
  await expect(page.getByTestId('lesson-done')).toContainText('+20');
}

/** Экзамен: все 10 задач решены верно. */
async function passExam(page: Page): Promise<void> {
  await page.getByTestId('exam-start').click();
  for (let i = 0; i < 10; i += 1) {
    const card = page.getByTestId('exam-puzzle');
    const item = PACK.get((await card.getAttribute('data-puzzle-id')) ?? '');
    if (!item) throw new Error('Задачи нет в шахматном пакете');
    for (let k = 1; k < item.moves.length; k += 2) {
      await expect(card).toHaveAttribute('data-ply', String(k));
      await playUci(page, item.moves[k]!);
    }
    await expect(page.getByTestId('solved')).toBeVisible();
    await page.getByTestId('exam-next').click();
  }
}

async function points(page: Page): Promise<string> {
  return (await page.locator('header .chip--points').getAttribute('aria-label')) ?? '';
}

test('M6: знакомство → путь → урок → экзамен «Правила» → следующая тема', async ({ page }) => {
  // 1. Знакомство: только шахматы, с нуля, цель по умолчанию
  await page.goto('./');
  await expect(page).toHaveURL(/#\/welcome/);
  await page.locator('[data-game="chess"]').click();
  for (let i = 0; i < 3; i += 1) await page.getByTestId('welcome-next').click();
  await page.getByTestId('welcome-start').click();

  // 2. Путь: этап «Правила», тема «сейчас» видна, вкладок игр нет (выбрана одна игра)
  await expect(h1(page)).toHaveText('Шахматы: правила');
  await expect(page.getByRole('group', { name: 'Игра' })).toHaveCount(0);
  await expect(page.getByTestId('today-skip')).toHaveCount(0);
  const start = page.locator('[data-now] a.btn');
  await expect(start).toBeInViewport();
  await expect(start).toHaveAttribute('data-lesson', 'chess.R05.L1');

  // 3. Урок «Мат в один ход»
  await start.click();
  await expect(h1(page)).toHaveText('Мат в один ход');
  await playLesson(page, 'chess.R05.L1');
  await expect.poll(() => points(page)).toMatch(/^20 /);

  // У остальных тем «Правил» уроков ещё нет — «сейчас» переходит в «Тактику»
  await page.goto('./#/');
  await expect(h1(page)).toHaveText('Шахматы: тактика');
  await expect(page.locator('[data-now]')).toHaveAttribute('data-topic', 'chess.T02');
  await expect(page.getByTestId('today-week')).toContainText('1 из 5 дней');
  await expect(page.getByLabel('Серия: 1 день подряд')).toBeVisible();

  // 4. Экзамен этапа «Правила» с карты курса
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'Курс' }).click();
  await expect(page.locator('[data-topic="chess.R05"]')).toContainText('Мат');
  await page.locator('[data-exam="chess.c1.s0"]').click();
  await expect(h1(page)).toHaveText('Экзамен: Правила');
  await passExam(page);
  await expect(page.getByTestId('exam-result')).toContainText('Экзамен сдан!');
  await expect.poll(() => points(page)).toMatch(/^70 /);
  await page.getByTestId('exam-result').getByRole('link', { name: 'К карте курса' }).click();
  await expect(page.locator('[data-stage="0"]')).toContainText('экзамен сдан');

  // 5. Следующая тема: «Двойной удар и вилка» — урок «Вилка конём»
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'Сегодня' }).click();
  await expect(h1(page)).toHaveText('Шахматы: тактика');
  await page.locator('[data-now] a.btn').click();
  await expect(h1(page)).toHaveText('Вилка конём');
  await playLesson(page, 'chess.T02.L1');
  await expect.poll(() => points(page)).toMatch(/^90 /);

  await page.goto('./#/');
  await expect(page.locator('[data-topic="chess.T02"]')).toContainText('пройдено');
  await expect(page.locator('[data-now]')).toHaveAttribute('data-topic', 'chess.T06');
  await expect(page.getByTestId('today-week')).toContainText('1 из 5 дней');
});
