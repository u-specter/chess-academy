/** Типы ядра шашек. Контракт: src/draughts/CONTRACT.md. */
export type Variant = 'russian' | 'international';
export type Color = 'white' | 'black';

export interface Piece {
  readonly color: Color;
  readonly king: boolean;
}

/** Позиция: номер тёмного поля (1…32 или 1…50) → фигура. Неизменяемая. */
export interface Position {
  readonly variant: Variant;
  readonly turn: Color;
  readonly pieces: ReadonlyMap<number, Piece>;
}

/** Ход или взятие одним целым. */
export interface Move {
  readonly from: number;
  readonly to: number;
  /** Поля приземления по порядку, включая to (без from). Для простого хода — [to]. */
  readonly path: readonly number[];
  /** Поля взятых фигур в порядке взятия. Пусто — ход без взятия. */
  readonly captured: readonly number[];
  /** Фигура закончила ход дамкой, а была простой. */
  readonly promotes: boolean;
}

/** Путь взятия без схлопывания (для пошагового ввода). Та же форма, что Move. */
export type CaptureSequence = Move;

export type IllegalReason = 'not-your-piece' | 'must-capture' | 'majority' | 'blocked';
