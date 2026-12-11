/** Типы задач (веха M3). Контракт: src/puzzles/CONTRACT.md. */
export type GameId = 'chess' | 'russian' | 'international';

export interface PuzzleSource {
  readonly kind: 'lichess' | 'design' | 'generated';
  /** Для Lichess — ссылка на партию (GameUrl). */
  readonly url?: string;
}

/** Шахматная задача в формате базы Lichess (CC0). */
export interface ChessPuzzle {
  /** 'lichess:00Mbv' */
  readonly id: string;
  readonly game: 'chess';
  /** FEN как в базе Lichess: позиция ДО хода соперника. */
  readonly fen: string;
  /** UCI. moves[0] — ход соперника; дальше по очереди ученик, соперник…; последний ход — ученика. */
  readonly moves: readonly string[];
  readonly rating: number;
  /** Главный мотив — ключ из CHESS_MOTIFS. */
  readonly motif: string;
  /** Все теги Lichess как есть. */
  readonly themes: readonly string[];
  readonly source: PuzzleSource;
}

/** Шашечная задача или упражнение на правила. Ход ученика — первый. */
export interface DraughtsPuzzle {
  /** 'gen:russian:must-capture:001', 'design:russian:1' */
  readonly id: string;
  readonly game: 'russian' | 'international';
  /** FEN ядра шашек (PDN), очередь хода — ученика. */
  readonly fen: string;
  /** Ходы в алгебраической записи ядра (moveToText(..., 'algebraic')): ученик, соперник, …; последний — ученика. */
  readonly solution: readonly string[];
  /** Оценка сложности вручную (шкала как у Lichess). */
  readonly rating: number;
  /** Ключ из DRAUGHTS_MOTIFS. */
  readonly motif: string;
  /** Условие: «Белые бьют. Найдите взятие.» */
  readonly task: string;
  /** Подсказка первого уровня. */
  readonly hint: string;
  readonly source: PuzzleSource;
}

export type Puzzle = ChessPuzzle | DraughtsPuzzle;

/** Мотив: название по-русски и подсказка первого уровня («стратегия поиска»). */
export interface Motif {
  /** «вилка», «связка» — строчными, как в фразе «Это была вилка». */
  readonly ru: string;
  /** Подсказка уровня 1, своими словами: «Ищите фигуру, которая нападёт сразу на две». */
  readonly hint: string;
}
