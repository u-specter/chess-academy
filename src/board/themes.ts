export type ChessTheme = 'wood' | 'green' | 'blue' | 'gray';
export type BoardTheme = ChessTheme | 'draughts';

export const CHESS_THEMES: readonly { id: ChessTheme; label: string }[] = [
  { id: 'wood', label: 'Дерево' },
  { id: 'green', label: 'Зелёная' },
  { id: 'blue', label: 'Синяя' },
  { id: 'gray', label: 'Серая' },
];
