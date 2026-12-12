import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chess.js';
import { algToSquare, parseFen, squareToAlg } from '../../src/draughts/index';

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

/** Сколько карточек реванша записано в базе `academy`. */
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
  // Запись в IndexedDB асинхронная: перезагрузка до её конца под нагрузкой теряла карточку реванша.
  await expect.poll(() => cardCount(page)).toBe(1);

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

test('русские шашки: задача на обязательное взятие — объяснение правила и решение', async ({ page }) => {
  // Рейтинг по русским шашкам 900 → задачи около 600, это упражнения «бить обязательно»
  await page.goto('./#/service');
  const file = {
    format: 'chess-academy-progress', version: 1, exportedAt: Date.now(), attempts: [], cards: [], points: 0,
    ratings: { russian: { rating: 900, rd: 350, vol: 0.06 } },
  };
  page.once('dialog', (d) => void d.accept());
  await page.locator('input[type="file"]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.getByText('Прогресс загружен из файла.')).toBeVisible();

  await openPuzzles(page);
  await page.getByRole('button', { name: 'Русские шашки' }).click();
  await expect(card(page)).toHaveAttribute('data-puzzle-id', /^gen:russian:must-capture:/);
  const id = (await card(page).getAttribute('data-puzzle-id'))!;
  const item = RUSSIAN.get(id) as PackItem & { fen: string };
  // Шашка, которая может только тихо ходить: тап по ней объясняет правило
  const quiet = quietPiece(item.fen, item.solution![0]!);
  await tap(page, quiet);
  await expect(page.getByTestId('message')).toContainText('Бить обязательно');
  await solveCurrent(page, RUSSIAN);
  await expect(page.locator('[data-square]')).toHaveCount(64);
});

/** Белая шашка, у которой есть только ход без взятия (не та, что бьёт по решению). */
function quietPiece(fen: string, solution: string): string {
  const pos = parseFen('russian', fen);
  const capturer = solution.split(/[-:]/)[0];
  for (const [n, p] of pos.pieces) {
    const sq = squareToAlg('russian', n);
    if (p.color !== 'white' || sq === capturer) continue;
    const free = legalMovesIgnoringCapture(pos, n);
    if (free) return sq;
  }
  throw new Error(`В задаче ${fen} нет шашки с тихим ходом`);
}

/** Есть ли у шашки на поле n простой ход вперёд на пустое поле. */
function legalMovesIgnoringCapture(pos: ReturnType<typeof parseFen>, n: number): boolean {
  const sq = squareToAlg('russian', n);
  const file = sq.charCodeAt(0);
  const rank = Number(sq.slice(1));
  return [-1, 1].some((df) => {
    const f = String.fromCharCode(file + df);
    if (f < 'a' || f > 'h' || rank + 1 > 8) return false;
    return !pos.pieces.has(algToSquare('russian', `${f}${rank + 1}`));
  });
}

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
