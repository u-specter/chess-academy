/**
 * Пакеты задач лежат в src/puzzles/data/*.json и грузятся по требованию.
 * import.meta.glob превращает каждый файл в отдельный JS-чанк: service worker кэширует его вместе
 * с приложением, поэтому задачи работают без сети.
 */
import type { GameId, Puzzle } from './types';

const LOADERS = import.meta.glob<unknown>('./data/*.json', { import: 'default' });

const cache = new Map<GameId, readonly Puzzle[]>();

export async function loadPack(game: GameId): Promise<readonly Puzzle[]> {
  const cached = cache.get(game);
  if (cached) return cached;
  const load = LOADERS[`./data/${game}.json`];
  if (!load) throw new Error(`Нет пакета задач для игры «${game}»`);
  const data = await load();
  if (!Array.isArray(data) || data.some((p) => !isPuzzleOf(p, game))) {
    throw new Error(`Пакет задач «${game}» повреждён`);
  }
  const pack = data as readonly Puzzle[];
  cache.set(game, pack);
  return pack;
}

function isPuzzleOf(p: unknown, game: GameId): boolean {
  if (typeof p !== 'object' || p === null) return false;
  const o = p as Record<string, unknown>;
  return o.game === game && typeof o.id === 'string' && typeof o.fen === 'string' && typeof o.motif === 'string';
}
