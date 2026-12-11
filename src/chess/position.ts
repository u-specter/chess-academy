import { Chess, validateFen, type Square as ChessSquare } from 'chess.js';
import type { Square } from '../board/types';
import { sanToRu } from './notation';

/** Код фигуры: цвет (w|b) + тип (K Q R B N P), как имена файлов в pieces/. */
export type PieceCode = `${'w' | 'b'}${'K' | 'Q' | 'R' | 'B' | 'N' | 'P'}`;
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface PlayedMove {
  readonly from: Square;
  readonly to: Square;
  readonly san: string;
  readonly ru: string;
  readonly position: ChessPosition;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Неизменяемая шахматная позиция поверх chess.js (BSD-2).
 * Каждый ход возвращает новую позицию — старую можно хранить для «назад» и истории.
 */
export class ChessPosition {
  private constructor(private readonly fenString: string) {}

  static start(): ChessPosition {
    return new ChessPosition(START_FEN);
  }

  static fromFen(fen: string): ChessPosition {
    const check = validateFen(fen);
    if (!check.ok) throw new Error(`Неверная позиция (FEN): ${check.error ?? fen}`);
    return new ChessPosition(fen);
  }

  fen(): string {
    return this.fenString;
  }

  private game(): Chess {
    return new Chess(this.fenString);
  }

  turn(): 'w' | 'b' {
    return this.game().turn();
  }

  pieces(): Partial<Record<Square, PieceCode>> {
    const out: Partial<Record<Square, PieceCode>> = {};
    for (const row of this.game().board()) {
      for (const cell of row) {
        if (cell) out[cell.square] = `${cell.color}${cell.type.toUpperCase()}` as PieceCode;
      }
    }
    return out;
  }

  /** Клетки, куда может пойти фигура с from (пусто, если ход не её стороны). */
  targets(from: Square): Square[] {
    const moves = this.game().moves({ square: from as ChessSquare, verbose: true });
    return [...new Set(moves.map((m) => m.to))];
  }

  isPromotion(from: Square, to: Square): boolean {
    return this.game()
      .moves({ square: from as ChessSquare, verbose: true })
      .some((m) => m.to === to && m.isPromotion());
  }

  /** Сделать ход. null — ход нелегален (или для превращения не указана фигура). */
  play(from: Square, to: Square, promotion?: PromotionPiece): PlayedMove | null {
    if (this.isPromotion(from, to) && !promotion) return null;
    const game = this.game();
    try {
      const move = game.move({ from, to, promotion });
      return { from, to, san: move.san, ru: sanToRu(move.san), position: new ChessPosition(game.fen()) };
    } catch {
      return null;
    }
  }

  isCheck(): boolean {
    return this.game().isCheck();
  }

  isCheckmate(): boolean {
    return this.game().isCheckmate();
  }

  isStalemate(): boolean {
    return this.game().isStalemate();
  }

  isDraw(): boolean {
    return this.game().isDraw();
  }

  /** Клетка короля стороны, которой шах (для подсветки hit), иначе null. */
  checkedKing(): Square | null {
    const game = this.game();
    if (!game.isCheck()) return null;
    const color = game.turn();
    for (const row of game.board()) {
      for (const cell of row) if (cell && cell.type === 'k' && cell.color === color) return cell.square;
    }
    return null;
  }
}
