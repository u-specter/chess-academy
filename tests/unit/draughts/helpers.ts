/**
 * Помощники для «золотых» тестов ядра шашек.
 *
 * Нумерация полей считается здесь НЕЗАВИСИМО от src/draughts (формула из CONTRACT.md и FMJD 2.6:
 * тёмные поля нумеруются построчно слева направо, начиная с верхнего ряда; a1 — тёмное поле).
 * num = (N − ряд)·N/2 + ⌊колонка/2⌋ + 1 — см. research/05-draughts-rules-libs.md §3.1.
 * Поэтому ошибка в algToSquare не «размазывается» по тестам правил: её ловит notation.test.ts.
 */
import type { Color, Move, Piece, Position, Variant } from '../../../src/draughts/types';

export const VARIANTS: readonly Variant[] = ['russian', 'international'];

export function boardSize(variant: Variant): number {
  return variant === 'russian' ? 8 : 10;
}

/** Номер тёмного поля по буквенно-цифровому имени ('c3' → 22 на 8×8). */
export function sq(variant: Variant, name: string): number {
  const n = boardSize(variant);
  const col = name.charCodeAt(0) - 97;
  const row = Number(name.slice(1));
  const valid = col >= 0 && col < n && Number.isInteger(row) && row >= 1 && row <= n;
  if (!valid || (col + row) % 2 !== 1) {
    throw new Error(`helpers.sq: нет тёмного поля ${name} на доске ${variant}`);
  }
  return (n - row) * (n / 2) + Math.floor(col / 2) + 1;
}

export function sqs(variant: Variant, names: readonly string[]): number[] {
  return names.map((s) => sq(variant, s));
}

export interface Setup {
  readonly w?: readonly string[];
  readonly wk?: readonly string[];
  readonly b?: readonly string[];
  readonly bk?: readonly string[];
}

/** Позиция из буквенно-цифровых полей: w/b — простые, wk/bk — дамки. */
export function build(variant: Variant, turn: Color, setup: Setup): Position {
  const groups: readonly [readonly string[] | undefined, Piece][] = [
    [setup.w, { color: 'white', king: false }],
    [setup.wk, { color: 'white', king: true }],
    [setup.b, { color: 'black', king: false }],
    [setup.bk, { color: 'black', king: true }],
  ];
  const entries = groups.flatMap(([names, piece]) =>
    (names ?? []).map((name) => [sq(variant, name), piece] as const),
  );
  return { variant, turn, pieces: new Map(entries) };
}

/** Канонический ключ хода (05 §3.1): откуда, куда, МНОЖЕСТВО взятых (числовая сортировка). */
export function canon(m: Pick<Move, 'from' | 'to' | 'captured'>): string {
  const caps = [...m.captured].sort((a, b) => a - b);
  return `${m.from}${caps.length ? 'x' : '-'}${m.to}[${caps.join(',')}]`;
}

/** Ожидаемый ключ, записанный в буквенно-цифровой нотации. */
export function key(variant: Variant, from: string, to: string, captured: readonly string[] = []): string {
  return canon({ from: sq(variant, from), to: sq(variant, to), captured: sqs(variant, captured) });
}

/** Отсортированное множество ключей (порядок ходов контрактом не задан). */
export function keySet(moves: readonly Pick<Move, 'from' | 'to' | 'captured'>[]): string[] {
  return [...new Set(moves.map(canon))].sort();
}

/** Ход в записи [откуда, куда, взятые?]. */
export type Spec = readonly [from: string, to: string, captured?: readonly string[]];

export function keysOf(variant: Variant, specs: readonly Spec[]): string[] {
  return [...new Set(specs.map(([f, t, c]) => key(variant, f, t, c ?? [])))].sort();
}

export function sortedNums(xs: readonly number[]): number[] {
  return [...xs].sort((a, b) => a - b);
}

/** Снимок фигур позиции для проверки неизменяемости. */
export function snapshot(pos: Position): string {
  const rows = [...pos.pieces.entries()]
    .sort(([a], [b]) => a - b)
    .map(([n, p]) => `${n}:${p.color[0]}${p.king ? 'K' : ''}`);
  return `${pos.variant}|${pos.turn}|${rows.join(',')}`;
}
