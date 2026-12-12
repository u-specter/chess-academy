/** Экран «Прогресс» (веха M7): цифры из сохранённого прогресса, слабое место ведёт на задачи по теме. */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

interface PackItem {
  id: string;
  motif: string;
}
const PACK = JSON.parse(readFileSync(new URL('../../src/puzzles/data/chess.json', import.meta.url), 'utf8')) as PackItem[];
const byMotif = (motif: string): PackItem[] => PACK.filter((p) => p.motif === motif);

const pad = (n: number): string => String(n).padStart(2, '0');
const todayKey = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function attempt(puzzleId: string, outcome: 'clean' | 'failed', at: number) {
  return { game: 'chess', puzzleId, context: 'daily', day: todayKey(), at, durationMs: 5000, outcome, hintLevel: 0, rated: true };
}

/** 5 вилок с первого раза и 3 связки с ошибкой; урок и экзамен «Правила» пройдены. */
function seed() {
  const t = Date.now();
  const forks = byMotif('fork').slice(0, 5).map((p, i) => attempt(p.id, 'clean', t + i));
  const pins = byMotif('pin').slice(0, 3).map((p, i) => attempt(p.id, 'failed', t + 10 + i));
  return {
    format: 'chess-academy-progress',
    version: 1,
    exportedAt: t,
    attempts: [...forks, ...pins],
    cards: [],
    ratings: {},
    points: 120,
    lessons: { 'chess.R05.L1': t },
    exams: { 'chess.c1.s0': { day: todayKey(), at: t, score: 9, size: 10, passed: true } },
    profile: { games: ['chess'], levels: { chess: 'new' }, weekGoal: 3, at: t },
  };
}

async function importFile(page: Page, file: unknown): Promise<void> {
  await page.goto('./#/service');
  page.once('dialog', (d) => void d.accept());
  await page.locator('input[type="file"]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.getByText('Прогресс загружен из файла.')).toBeVisible();
}

test('без занятий: нули, неделя пустая, слабых мест нет, награды закрыты', async ({ page }) => {
  await page.goto('./#/progress');
  await expect(page.getByTestId('tile-streak')).toHaveText(/0\s*дней подряд/);
  await expect(page.getByTestId('tile-points')).toHaveText(/0\s*очков/);
  await expect(page.getByTestId('tile-first-try')).toHaveText(/0 из 0\s*задач с первого раза/);
  await expect(page.getByTestId('progress-week').locator('[data-state="done"]')).toHaveCount(0);
  await expect(page.getByTestId('progress-weak')).toContainText('Слабых мест не видно');
  await expect(page.locator('[data-earned="true"]')).toHaveCount(0);
  // Без профиля — полосы по всем трём играм
  await expect(page.getByTestId('progress-games').locator('[data-game]')).toHaveCount(3);
});

test('цифры из прогресса совпадают с шапкой, слабая тема открывает задачи по ней', async ({ page }) => {
  await importFile(page, seed());
  await page.goto('./#/progress');

  await expect(page.getByTestId('tile-points')).toHaveText(/120\s*очков/);
  await expect(page.getByLabel('120 очков', { exact: true })).toBeVisible();
  await expect(page.getByTestId('tile-streak')).toHaveText(/1\s*день подряд/);
  await expect(page.getByLabel('Серия: 1 день подряд', { exact: true })).toBeVisible();
  await expect(page.getByTestId('tile-first-try')).toHaveText(/5 из 8\s*задач с первого раза/);
  await expect(page.getByTestId('tile-topics')).toHaveText(/^1 из \d+\s*тем пройдено$/);

  // Неделя: сегодня — учебный день
  await expect(page.getByTestId('progress-week').locator('[data-state="done"]')).toHaveCount(1);
  // Выбрана одна игра — одна полоса
  await expect(page.getByTestId('progress-games').locator('[data-game]')).toHaveCount(1);
  await expect(page.getByTestId('progress-games')).toContainText(/Шахматы\s*1 из \d+ тем/);

  const awards = page.getByTestId('progress-awards');
  for (const id of ['first-lesson', 'first-clean', 'exam-rules']) {
    await expect(awards.locator(`[data-award="${id}"]`)).toHaveAttribute('data-earned', 'true');
  }
  // Один учебный день: ни серии, ни цели недели (3 дня) ещё нет
  for (const id of ['streak-3', 'week-goal']) {
    await expect(awards.locator(`[data-award="${id}"]`)).toHaveAttribute('data-earned', 'false');
  }

  const weak = page.getByTestId('progress-weak').locator('[data-motif]');
  await expect(weak).toHaveCount(1);
  await expect(weak).toHaveAttribute('data-motif', 'pin');
  await expect(weak).toContainText('Связка');
  await expect(weak).toContainText('3 ошибки в 3 задачах.');

  await weak.getByRole('link', { name: 'Потренировать: связка' }).click();
  await expect(page).toHaveURL(/#\/puzzles\?.*motif=pin/);
  await expect(page.getByTestId('topic-filter')).toBeVisible();
  const id = await page.getByTestId('puzzle').getAttribute('data-puzzle-id');
  expect(PACK.find((p) => p.id === id)?.motif).toBe('pin');
});
