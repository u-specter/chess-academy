import { CHESS_MOTIFS } from './motifs-chess';
import { DRAUGHTS_MOTIFS } from './motifs-draughts';
import type { Motif, Puzzle } from './types';

const ALL: Readonly<Record<string, Motif>> = { ...CHESS_MOTIFS, ...DRAUGHTS_MOTIFS };

/** Мотив задачи. Неизвестный ключ — нейтральная запись, чтобы экран не падал. */
export function motifOf(puzzle: Puzzle): Motif {
  return ALL[puzzle.motif] ?? { ru: 'тактика', hint: 'Сначала посмотрите на все взятия и шахи.' };
}

/** Название мотива по ключу: «вилка», «мат в 1 ход». */
export function motifName(key: string): string {
  return ALL[key]?.ru ?? key;
}
