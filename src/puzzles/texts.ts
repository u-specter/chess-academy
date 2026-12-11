import { plural } from '../lib/plural';
import type { Puzzle } from './types';

/** Условие задачи. Для шахмат строится по тегам Lichess, для шашек записано в пакете. */
export function taskText(puzzle: Puzzle, side: 'w' | 'b'): string {
  if (puzzle.game !== 'chess') return puzzle.task;
  const who = side === 'w' ? 'Белые' : 'Чёрные';
  const mateIn = puzzle.themes.map((t) => /^mateIn(\d)$/.exec(t)?.[1]).find(Boolean);
  if (mateIn) {
    const n = Number(mateIn);
    return `${who} начинают и ставят мат в ${n} ${plural(n, ['ход', 'хода', 'ходов'])}.`;
  }
  if (puzzle.themes.includes('mate')) return `${who} начинают и ставят мат.`;
  if (puzzle.themes.includes('equality')) return `${who} начинают и спасаются.`;
  return `${who} начинают и выигрывают.`;
}
