/**
 * Запись полей и ходов.
 * Нумерация — CONTRACT.md и FMJD 2.6. Официальная запись (CONTRACT, Минспорт 6.1.6, FMJD):
 * russian — буквенно-цифровая ('c3-d4', взятие 'c3:e5:g7'), international — номера ('32-28', взятие '28x37').
 */
import { boardSize, coordToNum, isDark, isSquare, numToCoord, onBoard } from './board';
import { moveKey } from './movegen';
import type { Move, Variant } from './types';

export type NotationStyle = 'official' | 'numeric' | 'algebraic';

const ALG_RE = /^([a-z])(\d{1,2})$/;

export function squareToAlg(variant: Variant, n: number): string {
  if (!isSquare(variant, n)) {
    throw new RangeError(`Нет поля с номером ${n} на доске ${variant}`);
  }
  const c = numToCoord(boardSize(variant), n);
  return `${String.fromCharCode(97 + c.col)}${c.row}`;
}

export function algToSquare(variant: Variant, s: string): number {
  const match = ALG_RE.exec(s);
  const size = boardSize(variant);
  const coord = match ? { col: match[1]!.charCodeAt(0) - 97, row: Number(match[2]) } : null;
  if (!coord || !onBoard(size, coord) || !isDark(coord)) {
    throw new RangeError(`Нет тёмного поля «${s}» на доске ${variant}`);
  }
  return coordToNum(size, coord);
}

function algebraic(variant: Variant, m: Move): string {
  const sep = m.captured.length > 0 ? ':' : '-';
  return [m.from, ...m.path].map((n) => squareToAlg(variant, n)).join(sep);
}

/** Есть ли среди легальных другой ход с теми же началом и концом (запись 'AxB' была бы неоднозначной). */
function isAmbiguous(m: Move, legal: readonly Move[]): boolean {
  const k = moveKey(m);
  return legal.some((x) => x.from === m.from && x.to === m.to && moveKey(x) !== k);
}

/**
 * FMJD 8.2: только начало и конец ('28x37'). Если такая пара неоднозначна среди legal —
 * все поля приземления ('6x15x8'), как «все поля поворота» Минспорт 6.1.6 (research/02 §1.5).
 */
function numeric(m: Move, legal: readonly Move[]): string {
  if (m.captured.length === 0) return `${m.from}-${m.to}`;
  if (isAmbiguous(m, legal)) return [m.from, ...m.path].join('x');
  return `${m.from}x${m.to}`;
}

/**
 * Текст хода. legal — легальные ходы позиции (legalMoves или legalSequences); нужен только
 * числовой записи, чтобы различить разные взятия с одинаковыми началом и концом.
 */
export function moveToText(
  variant: Variant,
  m: Move,
  style: NotationStyle = 'official',
  legal: readonly Move[] = [],
): string {
  const resolved = style === 'official' ? (variant === 'russian' ? 'algebraic' : 'numeric') : style;
  return resolved === 'algebraic' ? algebraic(variant, m) : numeric(m, legal);
}
