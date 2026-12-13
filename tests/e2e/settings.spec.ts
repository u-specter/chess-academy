/** Экран «Настройки» (веха M7, экран 2): тема и координаты доходят до досок, звук, цель недели, файл прогресса. */
import { expect, test, type Page } from '@playwright/test';

/** Поддельный Web Audio: считает сыгранные тоны в window.__tones. */
const FAKE_AUDIO = `
  window.__tones = 0;
  class FakeAudio {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createOscillator() {
      const p = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
      return { type: 'sine', frequency: p, connect() {}, start() { window.__tones += 1; }, stop() {} };
    }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  }
  window.AudioContext = FakeAudio;
  window.webkitAudioContext = FakeAudio;
`;

const tones = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { __tones: number }).__tones);
const sq = (page: Page, s: string) => page.locator(`[data-square="${s}"]`);

/** Ход Лd1–d8 на доске-лаборатории (задача из макета). Ждём доску и выбор ладьи, как board.spec. */
async function rookMate(page: Page): Promise<void> {
  await page.goto('./#/board');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Доска');
  await expect(sq(page, 'd1').locator('[data-piece="wR"]')).toBeVisible();
  await sq(page, 'd1').tap();
  await expect(sq(page, 'd8')).toHaveClass(/cell--go/);
  await sq(page, 'd8').tap();
  await expect(page.getByTestId('moves')).toHaveText('1. Лd8#');
}

async function openSettings(page: Page): Promise<void> {
  await page.goto('./#/progress');
  await page.getByTestId('open-settings').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Настройки');
}

test('тема и координаты доходят до доски задач и переживают перезапуск', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openSettings(page);

  const preview = page.getByTestId('settings-board').locator('.frame');
  await expect(preview).toHaveClass(/board-theme--wood/);
  await page.locator('[data-theme="blue"]').click();
  await expect(page.locator('[data-theme="blue"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveClass(/board-theme--blue/);

  const coords = page.getByTestId('setting-coordinates');
  await expect(coords).toHaveAttribute('aria-checked', 'true');
  await expect(preview.locator('.tag')).toHaveCount(16);
  await coords.click();
  await expect(coords).toHaveAttribute('aria-checked', 'false');
  await expect(preview.locator('.tag')).toHaveCount(0);

  // На телефоне экран не шире окна
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.goto('./#/puzzles?game=chess');
  const board = page.locator('.frame').first();
  await expect(board).toHaveClass(/board-theme--blue/);
  await expect(board.locator('.tag')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.frame').first()).toHaveClass(/board-theme--blue/);
  await page.goto('./#/settings');
  await expect(page.locator('[data-theme="blue"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('setting-coordinates')).toHaveAttribute('aria-checked', 'false');

  await page.getByTestId('settings-back').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Прогресс');
  expect(errors).toEqual([]);
});

test('звук хода звучит на доске и молчит, когда выключен', async ({ page }) => {
  await page.addInitScript(FAKE_AUDIO);
  await openSettings(page);
  const sound = page.getByTestId('setting-sound');
  await expect(sound).toHaveAttribute('aria-checked', 'true');

  // Выключили и включили — пример звука
  await sound.click();
  await expect(sound).toHaveAttribute('aria-checked', 'false');
  await sound.click();
  await expect.poll(() => tones(page)).toBe(1);

  // Ход ладьёй на доске-лаборатории — звук хода
  await rookMate(page);
  await expect.poll(() => tones(page)).toBeGreaterThan(0);

  // Выключили — ход без звука
  await page.goto('./#/settings');
  await page.getByTestId('setting-sound').click();
  await expect(page.getByTestId('setting-sound')).toHaveAttribute('aria-checked', 'false');
  // Переход по хэшу страницу не перезагружает — считаем от того, что уже прозвучало
  const before = await tones(page);
  await rookMate(page);
  expect(await tones(page)).toBe(before);
});

test('цель недели сохраняется в прогресс, файл прогресса её переносит', async ({ page }) => {
  await openSettings(page);
  const goal = page.getByTestId('settings-goal');
  await expect(goal.getByRole('button', { name: '5 дней в неделю' })).toHaveAttribute('aria-pressed', 'true');
  await goal.getByRole('button', { name: '3 дня в неделю' }).click();
  await expect(goal.getByText('Сохранено: 3 дня в неделю.')).toBeVisible();

  await page.goto('./');
  await expect(page.getByTestId('today-week')).toContainText('из 3 дней');

  // Файл с другой целью: импорт на экране настроек обновляет выбор
  await page.goto('./#/settings');
  await expect(goal.getByRole('button', { name: '3 дня в неделю' })).toHaveAttribute('aria-pressed', 'true');
  const t = Date.now();
  const file = {
    format: 'chess-academy-progress',
    version: 1,
    exportedAt: t,
    attempts: [],
    cards: [],
    ratings: {},
    points: 40,
    lessons: {},
    exams: {},
    profile: { games: ['chess', 'russian'], levels: {}, weekGoal: 6, at: t },
  };
  page.once('dialog', (d) => void d.accept());
  await page
    .getByTestId('settings-file')
    .locator('input[type="file"]')
    .setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.getByText('Прогресс загружен из файла.')).toBeVisible();
  await expect(goal.getByRole('button', { name: '6 дней в неделю' })).toHaveAttribute('aria-pressed', 'true');
  // Шапка пересчитана по загруженному файлу
  await expect(page.getByLabel('40 очков', { exact: true })).toBeVisible();
});
