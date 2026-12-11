/** Режимы служебного экрана «Доска» (веха M1). Позиция задачи — из design/screens/Puzzle.dc.html. */
export type LabModeId = 'puzzle' | 'game' | 'promotion';

export interface LabMode {
  readonly id: LabModeId;
  readonly tab: string;
  readonly fen: string;
  readonly task: string;
  readonly theme?: string;
  readonly hint?: string;
  readonly solution?: string;
  /** Решение в русской записи — для проверки задачи */
  readonly answer?: string;
}

export const LAB_MODES: readonly LabMode[] = [
  {
    id: 'puzzle',
    tab: 'Задача',
    fen: '6k1/5ppp/8/8/8/8/1q3PPP/3R2K1 w - - 0 1',
    task: 'Белые начинают и ставят мат в один ход.',
    theme: 'слабость последней горизонтали',
    hint: 'Чёрного короля закрывают собственные пешки. Какая фигура даст шах по восьмой горизонтали?',
    solution: '1. Лd8#. Королю некуда уйти, закрыться или взять ладью чёрным нечем.',
    answer: 'Лd8#',
  },
  {
    id: 'game',
    tab: 'Партия',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    task: 'Ходите за обе стороны: нелегальный ход доска не примет.',
  },
  {
    id: 'promotion',
    tab: 'Превращение',
    fen: 'k7/4P3/8/8/8/8/8/7K w - - 0 1',
    task: 'Проведите пешку e7 в ферзя или другую фигуру.',
  },
];
