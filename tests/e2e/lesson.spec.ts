import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Уроки читаем прямо из репозитория: тест знает линии и играет их тапами. */
interface StepData {
  n: number;
  expected: { line: string[] }[];
  mistakes: { move: string; reply?: string }[];
}
function lesson(id: string): { game: string; steps: StepData[] } {
  return JSON.parse(readFileSync(new URL(`../../src/content/data/lessons/${id}.json`, import.meta.url), 'utf8'));
}

const PROMO: Readonly<Record<string, string>> = { q: 'Ферзь', r: 'Ладья', b: 'Слон', n: 'Конь' };

async function tap(page: Page, square: string): Promise<void> {
  await page.locator(`[data-square="${square}"]`).tap();
}

async function play(page: Page, chess: boolean, text: string): Promise<void> {
  const squares = chess ? [text.slice(0, 2), text.slice(2, 4)] : text.split(/[-:]/);
  for (const sq of squares) await tap(page, sq);
  const promo = chess ? PROMO[text[4] ?? ''] : undefined;
  if (promo) await page.getByRole('button', { name: promo, exact: true }).click();
}

const stepCard = (page: Page) => page.getByTestId('step');

/** Пройти урок (или первые `count` шагов) по первой линии каждого шага. */
async function playLesson(page: Page, id: string, count = Infinity): Promise<void> {
  const data = lesson(id);
  const chess = data.game === 'chess';
  const steps = data.steps.slice(0, count);
  for (const [i, step] of steps.entries()) {
    await expect(stepCard(page)).toHaveAttribute('data-step', String(step.n));
    const line = step.expected[0]?.line ?? [];
    for (let k = 0; k < line.length; k += 2) {
      await expect(stepCard(page)).toHaveAttribute('data-ply', String(k));
      await play(page, chess, line[k]!);
    }
    await expect(page.getByTestId('solved')).toBeVisible();
    if (i < steps.length - 1) await page.getByRole('button', { name: 'Дальше', exact: true }).click();
  }
}

async function points(page: Page): Promise<string> {
  return (await page.locator('header .chip--points').getAttribute('aria-label')) ?? '';
}

test('шахматный урок: ошибка опровергается, урок пройден, +20 очков один раз', async ({ page }) => {
  await page.goto('./#/course');
  await page.locator('[data-lesson="chess.T06.L1"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Мат по последней горизонтали');
  await expect(page.getByTestId('draft')).toBeVisible();
  // В фокус-режиме нижних вкладок нет.
  await expect(page.getByRole('navigation', { name: 'Разделы' })).toHaveCount(0);

  // «Дальше» закрыт, пока шаг не пройден; шаги впереди закрыты.
  await expect(page.getByRole('button', { name: 'Дальше', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Шаг 2:/ })).toBeDisabled();

  // Типичная ошибка: Лd7 — ответ Фa1+ и объяснение.
  await play(page, true, 'd1d7');
  const mistake = page.getByTestId('mistake');
  await expect(mistake).toContainText('Лd7?');
  await expect(mistake).toContainText('Фa1+');
  await mistake.getByRole('button', { name: 'Ещё раз' }).click();
  await expect(mistake).toHaveCount(0);

  await playLesson(page, 'chess.T06.L1');
  await expect(page.getByTestId('lesson-done')).toHaveText('Урок пройден: +20 очков');
  await expect.poll(() => points(page)).toBe('20 очков');

  // «К задачам по теме» — подборка мотива темы в шахматах.
  await page.getByTestId('practice').click();
  await expect(page.getByTestId('topic-filter')).toContainText('мат по последней горизонтали');
  await expect(page.getByTestId('puzzle')).toBeVisible();

  // Повтор урока: все шаги открыты, очков больше нет.
  await page.goto('./#/lesson/chess.T06.L1');
  await expect(page.getByRole('button', { name: /^Шаг 5:/ })).toBeEnabled();
  await page.getByRole('button', { name: /^Шаг 5:/ }).click();
  await play(page, true, 'f5f8');
  await expect(stepCard(page)).toHaveAttribute('data-ply', '2');
  await play(page, true, 'f1f8');
  await expect(page.getByTestId('lesson-done')).toHaveText('Урок пройден');
  await expect.poll(() => points(page)).toBe('20 очков');
});

test('ход не из урока: «Не то», затем «Показать ход» обводит поля', async ({ page }) => {
  await page.goto('./#/lesson/chess.T06.L1');
  await play(page, true, 'g1f1');
  await expect(page.getByTestId('wrong')).toContainText('Крf1');
  await page.getByRole('button', { name: 'Показать ход' }).click();
  await expect(page.getByTestId('reveal')).toBeVisible();
  await expect(page.locator('[data-square="d1"]')).toHaveAttribute('data-mark', 'go');
});

test('русские шашки: урок проходится, линия кончается ответом соперника', async ({ page }) => {
  await page.goto('./#/lesson/russian.RO3.L1');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('бить обязательно');
  await playLesson(page, 'russian.RO3.L1');
  await expect(page.getByTestId('lesson-done')).toContainText('+20');
  await page.getByTestId('practice').click();
  await expect(page.getByRole('button', { name: 'Русские шашки' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('topic-filter')).toBeVisible();
});

test('международные шашки: доска 10×10 почти во всю ширину телефона', async ({ page }) => {
  await page.goto('./#/lesson/international.MO3.L1');
  const cell = await page.locator('[data-square="a1"]').boundingBox();
  expect(cell?.width ?? 0).toBeGreaterThanOrEqual(35);
  await playLesson(page, 'international.MO3.L1');
  await expect(page.getByTestId('lesson-done')).toBeVisible();
});

test('урок, не прошедший проверку, не открывается', async ({ page }) => {
  await page.goto('./#/lesson/chess.T02.mockup');
  await expect(page.getByRole('heading', { name: 'Урок не открылся' })).toBeVisible();
  await page.goto('./#/course');
  await expect(page.locator('[data-lesson="chess.T02.mockup"]')).toContainText('Не прошёл проверку');
});

test('липкий ряд кнопок виден без прокрутки, доска 8×8 — клетка не меньше 44px', async ({ page }) => {
  await page.goto('./#/lesson/chess.R05.L1');
  const back = page.getByRole('button', { name: 'Назад' });
  await expect(back).toBeInViewport();
  const cell = await page.locator('[data-square="a1"]').boundingBox();
  expect(cell?.width ?? 0).toBeGreaterThanOrEqual(44);
});

test('ошибка на телефоне: объяснение видно над липким рядом, фокус на «Ещё раз», потом на шаге', async ({ page }) => {
  await page.goto('./#/lesson/chess.T02.L1');
  await playLesson(page, 'chess.T02.L1', 1);
  await page.getByRole('button', { name: 'Дальше', exact: true }).click();
  await play(page, true, 'd6b5');
  const mistake = page.getByTestId('mistake');
  await expect(mistake).toBeInViewport({ ratio: 1 });
  const note = await mistake.boundingBox();
  const bar = await page.getByRole('button', { name: 'Назад' }).boundingBox();
  expect((note?.y ?? 0) + (note?.height ?? 0)).toBeLessThanOrEqual((bar?.y ?? 0) - 12);
  const retry = mistake.getByRole('button', { name: 'Ещё раз' });
  await expect(retry).toBeFocused();
  await retry.click();
  await expect(page.getByTestId('step-title')).toBeFocused();
});

test('последний шаг: «Дальше» виден, но закрыт, пока шаг не пройден', async ({ page }) => {
  await page.goto('./#/lesson/chess.R05.L1');
  await playLesson(page, 'chess.R05.L1', 4);
  await page.getByRole('button', { name: 'Дальше', exact: true }).click();
  await expect(stepCard(page)).toHaveAttribute('data-step', '5');
  await expect(page.getByRole('button', { name: 'Дальше', exact: true })).toBeDisabled();
});

test('подборка по теме сбрасывается вкладкой «Задачи» и вкладкой игры', async ({ page }) => {
  await page.goto('./#/puzzles?game=russian&motif=must-capture');
  await expect(page.getByTestId('topic-filter')).toBeVisible();
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'Задачи' }).click();
  await expect(page.getByTestId('topic-filter')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Шахматы' })).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(page.getByTestId('topic-filter')).toBeVisible();
  await page.getByRole('button', { name: 'Все задачи' }).click();
  await expect(page.getByTestId('topic-filter')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Русские шашки' })).toHaveAttribute('aria-pressed', 'true');
});

test('карта курса: «сейчас» сдвигается после урока, «‹ Курс» возвращает на вкладку игры', async ({ page }) => {
  await page.goto('./#/course');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Карта курса');
  const r01 = page.locator('[data-topic="chess.R01"]');
  await expect(r01).toHaveAttribute('aria-current', 'step');
  // У всех шахматных тем есть урок; этап без тем свёрнут.
  await expect(page.locator('div[data-topic^="chess."]')).toHaveCount(0);
  await expect(page.locator('[data-stage="2"]')).toContainText('темы готовятся');
  await expect(page.locator('[data-stage="2"] .nodes')).toHaveCount(0);

  await r01.click();
  await playLesson(page, 'chess.R01.L1');
  await expect(page.getByTestId('lesson-done')).toBeVisible();
  await page.getByRole('link', { name: 'Курс' }).click();
  await expect(page).toHaveURL(/#\/course\?game=chess$/);
  await expect(page.locator('[data-topic="chess.R01"]')).toHaveClass(/node--done/);
  await expect(page.locator('[data-topic="chess.R02"]')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByText('Пройдено 1 из 14 тем.')).toBeVisible();

  // Вкладка игры живёт в адресе: из урока русских шашек «‹ Курс» ведёт на русские шашки.
  await page.getByRole('button', { name: 'Русские шашки' }).click();
  await expect(page).toHaveURL(/game=russian/);
  // У всех тем русских шашек тоже есть урок: тема без урока была бы div, а не ссылкой.
  await expect(page.locator('[data-topic="russian.RO1"]')).toBeVisible();
  await expect(page.locator('div[data-topic^="russian."]')).toHaveCount(0);
  await page.locator('[data-topic="russian.RO3"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ход простой');
  await page.getByRole('link', { name: 'Курс' }).click();
  await expect(page.getByRole('button', { name: 'Русские шашки' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Круг 1 · уровни L0–L1')).toBeVisible();
});

test('международные шашки: все темы с уроками, поля подписаны номерами', async ({ page }) => {
  await page.goto('./#/course?game=international');
  await expect(page.locator('[data-topic="international.MO1"]')).toBeVisible();
  await expect(page.locator('div[data-topic^="international."]')).toHaveCount(0);
  await page.locator('[data-topic="international.MO1"]').click();
  await expect(page.locator('[data-square="e5"]')).toContainText('28');
});

// Уроки проходятся с доски: рокировка, превращение, взятие на проходе; серии, дамки и турецкий удар в шашках.
const PLAYED = [
  ...['R01.L1', 'R02.L1', 'R02.L2', 'R03.L1', 'R04.L1', 'R06.L1', 'R07.L1', 'R08.L1', 'R09.L1', 'R10.L1', 'R11.L1', 'T01.L1'].map((id) => `chess.${id}`),
  ...[1, 2, 4, 5, 6, 7, 8, 9].map((n) => `russian.RO${n}.L1`),
  ...[1, 2, 4, 5, 6, 7, 8].map((n) => `international.MO${n}.L1`),
];
for (const id of PLAYED) {
  test(`урок ${id} проходится до конца`, async ({ page }) => {
    await page.goto(`./#/lesson/${id}`);
    await playLesson(page, id);
    await expect(page.getByTestId('lesson-done')).toBeVisible();
  });
}
