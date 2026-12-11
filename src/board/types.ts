/** Клетка в алгебраической записи: a1…h8 для 8×8, a1…j10 для 10×10. */
export type Square = string;

/** Подсветки из DESIGN.md: go — ход (рамка #6C3BFF), hit — под ударом (#FFB3B6 + рамка #C93338). */
export type Mark = 'go' | 'hit';

export type Orientation = 'white' | 'black';

export interface BoardMove {
  readonly from: Square;
  readonly to: Square;
}
