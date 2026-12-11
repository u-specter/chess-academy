import { CHESS_MOTIFS } from './motifs-chess';
import { DRAUGHTS_MOTIFS } from './motifs-draughts';
import type { Motif, Puzzle } from './types';

const ALL: Readonly<Record<string, Motif>> = { ...CHESS_MOTIFS, ...DRAUGHTS_MOTIFS };

/** Мотив задачи. Неизвестный ключ — нейтральная запись, чтобы экран не падал. */
export function motifOf(puzzle: Puzzle): Motif {
  return ALL[puzzle.motif] ?? { ru: 'тактика', hint: 'Сначала посмотрите на все взятия и шахи.' };
}
