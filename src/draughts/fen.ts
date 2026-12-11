/**
 * PDN FEN: 'W:W31,32,K45:B1,2'. Первая буква — сторона хода, затем списки фигур белых и чёрных.
 * Элемент списка: номер поля, 'K' + номер (дамка) или диапазон 'a-b' (можно 'Ka-b').
 * Каноническая запись (toFen): номера по возрастанию, без диапазонов, K перед номером дамки.
 */
import { isSquare } from './board';
import type { Color, Piece, Position, Variant } from './types';

const ITEM_RE = /^(K?)(\d+)(?:-(\d+))?$/;
const COLOR_OF: ReadonlyMap<string, Color> = new Map([
  ['W', 'white'],
  ['B', 'black'],
]);

function fenError(fen: string, why: string): Error {
  return new Error(`Неверный FEN «${fen}»: ${why}`);
}

/** Номера полей одного элемента списка; бросает Error при неверной записи. */
function parseItem(variant: Variant, fen: string, item: string): { squares: number[]; king: boolean } {
  const match = ITEM_RE.exec(item);
  if (!match) throw fenError(fen, `не разобран элемент «${item}»`);
  const first = Number(match[2]);
  const last = match[3] === undefined ? first : Number(match[3]);
  if (!isSquare(variant, first) || !isSquare(variant, last) || last < first) {
    throw fenError(fen, `поле вне доски в «${item}»`);
  }
  const squares = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return { squares, king: match[1] === 'K' };
}

/** Секция 'W31,32,K45' или 'B' (пустая) → пары [поле, фигура]. */
function parseSide(variant: Variant, fen: string, section: string): { color: Color; entries: [number, Piece][] } {
  const color = COLOR_OF.get(section.charAt(0));
  if (!color) throw fenError(fen, `секция «${section}» должна начинаться с W или B`);
  const body = section.slice(1);
  const items = body === '' ? [] : body.split(',');
  const entries = items.flatMap((item) => {
    const { squares, king } = parseItem(variant, fen, item.trim());
    return squares.map((n): [number, Piece] => [n, { color, king }]);
  });
  return { color, entries };
}

function collect(fen: string, sides: readonly { color: Color; entries: [number, Piece][] }[]): Map<number, Piece> {
  const pieces = new Map<number, Piece>();
  for (const side of sides) {
    for (const [n, piece] of side.entries) {
      if (pieces.has(n)) throw fenError(fen, `поле ${n} указано дважды`);
      pieces.set(n, piece);
    }
  }
  return pieces;
}

export function parseFen(variant: Variant, fen: string): Position {
  const parts = fen.trim().replace(/\.$/, '').split(':');
  const turn = COLOR_OF.get(parts[0] ?? '');
  if (!turn) throw fenError(fen, 'первым должен идти ход: W или B');
  const sections = parts.slice(1);
  if (sections.length < 1 || sections.length > 2) throw fenError(fen, 'нужны секции W… и B…');
  const sides = sections.map((s) => parseSide(variant, fen, s));
  if (new Set(sides.map((s) => s.color)).size !== sides.length) {
    throw fenError(fen, 'секция одного цвета указана дважды');
  }
  return { variant, turn, pieces: collect(fen, sides) };
}

function sideList(pos: Position, color: Color): string {
  return [...pos.pieces.entries()]
    .filter(([, p]) => p.color === color)
    .sort(([a], [b]) => a - b)
    .map(([n, p]) => (p.king ? `K${n}` : `${n}`))
    .join(',');
}

export function toFen(pos: Position): string {
  const turn = pos.turn === 'white' ? 'W' : 'B';
  return `${turn}:W${sideList(pos, 'white')}:B${sideList(pos, 'black')}`;
}
