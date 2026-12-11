/** Режимы служебного экрана «Доска» (вехи M1–M2). Позиции задач — из design/screens/Puzzle.dc.html. */
import { fenFromAlgebraic } from '../../draughts/ui/setup';

export type LabGame = 'chess' | 'russian' | 'international';

export interface LabMode {
  readonly id: string;
  readonly game: LabGame;
  readonly label: string;
  /** FEN: шахматный для chess, PDN-FEN шашек для остальных */
  readonly fen: string;
  readonly task: string;
  readonly theme?: string;
  readonly hint?: string;
  readonly solution?: string;
  /** Решение ход за ходом, ходы соперника тоже (их делает ученик). Шахматы — русская запись, шашки — буквенная */
  readonly answer?: readonly string[];
}

export const LAB_GAMES: readonly { id: LabGame; label: string }[] = [
  { id: 'chess', label: 'Шахматы' },
  { id: 'russian', label: 'Русские шашки' },
  { id: 'international', label: 'Международные' },
];

const DRAUGHTS_TASK = 'Белые начинают и выигрывают шашку. Ходите за обе стороны.';
const DRAUGHTS_THEME = 'жертва ради двойного удара';
const DRAUGHTS_HINT = 'Бить обязательно. Отдайте шашку так, чтобы чёрная встала на c3.';

export const LAB_MODES: readonly LabMode[] = [
  {
    id: 'chess-puzzle',
    game: 'chess',
    label: 'Задача',
    fen: '6k1/5ppp/8/8/8/8/1q3PPP/3R2K1 w - - 0 1',
    task: 'Белые начинают и ставят мат в один ход.',
    theme: 'слабость последней горизонтали',
    hint: 'Чёрного короля закрывают собственные пешки. Какая фигура даст шах по восьмой горизонтали?',
    solution: '1. Лd8#. Королю некуда уйти, закрыться или взять ладью чёрным нечем.',
    answer: ['Лd8#'],
  },
  {
    id: 'chess-game',
    game: 'chess',
    label: 'Партия',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    task: 'Ходите за обе стороны: нелегальный ход доска не примет.',
  },
  {
    id: 'chess-promotion',
    game: 'chess',
    label: 'Превращение',
    fen: 'k7/4P3/8/8/8/8/8/7K w - - 0 1',
    task: 'Проведите пешку e7 в ферзя или другую фигуру.',
  },
  {
    id: 'russian-puzzle',
    game: 'russian',
    label: 'Задача',
    fen: fenFromAlgebraic('russian', 'W', ['a1', 'b2', 'c3', 'g1'], ['a5', 'e5', 'h6']),
    task: DRAUGHTS_TASK,
    theme: DRAUGHTS_THEME,
    hint: DRAUGHTS_HINT,
    solution: '1. c3-b4 a5:c3 2. b2:d4:f6. Отдали одну шашку, взяли две.',
    answer: ['c3-b4', 'a5:c3', 'b2:d4:f6'],
  },
  {
    id: 'russian-game',
    game: 'russian',
    label: 'Партия',
    fen: 'W:W21-32:B1-12',
    task: 'Ходите за обе стороны. Простая бьёт и назад, дамка ходит далеко, бить обязательно.',
  },
  {
    id: 'international-puzzle',
    game: 'international',
    label: 'Задача',
    fen: fenFromAlgebraic('international', 'W', ['a1', 'b2', 'c3', 'g1', 'i3'], ['a5', 'e5', 'h8', 'j8']),
    task: DRAUGHTS_TASK,
    theme: DRAUGHTS_THEME,
    hint: DRAUGHTS_HINT,
    solution: '1. 37-31 26x37 2. 41x23 (c3-b4, a5:c3, b2:d4:f6). Отдали одну шашку, взяли две.',
    answer: ['c3-b4', 'a5:c3', 'b2:d4:f6'],
  },
  {
    id: 'international-game',
    game: 'international',
    label: 'Партия',
    fen: 'W:W31-50:B1-20',
    task: 'Ходите за обе стороны. Действует правило большинства: брать нужно больше всего шашек.',
  },
];

export function modesOf(game: LabGame): LabMode[] {
  return LAB_MODES.filter((m) => m.game === game);
}
