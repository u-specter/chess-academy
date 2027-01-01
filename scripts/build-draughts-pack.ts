/**
 * Сборка пакетов шашечных задач (веха M3, src/puzzles/CONTRACT.md §C):
 * src/puzzles/data/russian.json и international.json.
 *
 * Первой идёт задача из макета design/screens/Puzzle.dc.html, дальше — упражнения на правила,
 * которые строит ядро шашек из случайных разреженных позиций (открытых шашечных задач нет, PLAN §4.1).
 * Случайность детерминирована: у каждой пары (вариант, вид) свой сид, поэтому повторный запуск
 * даёт те же байты. Однозначность решения проверяется перебором (см. checkRules, checkCombination).
 *
 * Запуск: npm run build:draughts-pack
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIRS, boardSize, isForward, isPromotionSquare, numToCoord, raysFrom, squareCount } from '../src/draughts/board';
import { allCaptureSequences } from '../src/draughts/captures';
import { algToSquare, applyMove, legalMoves, legalSequences, moveKey, moveToText, parseFen, toFen } from '../src/draughts/index';
import type { Color, Move, Piece, Position, Variant } from '../src/draughts/types';
import { fenFromAlgebraic } from '../src/draughts/ui/setup';
import { DRAUGHTS_MOTIFS } from '../src/puzzles/motifs-draughts';
import type { DraughtsPuzzle } from '../src/puzzles/types';

type Kind = 'must-capture' | 'multi-capture' | 'king-capture' | 'promotion-capture' | 'majority' | 'combination';

const KINDS: Readonly<Record<Variant, readonly Kind[]>> = {
  russian: ['must-capture', 'multi-capture', 'king-capture', 'promotion-capture', 'combination'],
  international: ['must-capture', 'multi-capture', 'king-capture', 'majority', 'combination'],
};

const TARGET: Readonly<Record<Kind, number>> = {
  'must-capture': 16,
  'multi-capture': 16,
  'king-capture': 16,
  'promotion-capture': 16,
  majority: 16,
  combination: 12,
};

/** Предел попыток на вид — не время: иначе результат зависел бы от скорости машины. */
const ATTEMPTS: Readonly<Record<Kind, number>> = {
  'must-capture': 200_000,
  'multi-capture': 400_000,
  'king-capture': 600_000,
  'promotion-capture': 3_000_000,
  majority: 1_000_000,
  combination: 3_000_000,
};

const SEED = 'academy-m3-draughts';
/** Цель комбинации: выигрыш хотя бы одной шашки (по счёту фигур) после ответа соперника. */
const GOAL_GAIN = 1;
const WIN = 99;

// ───────────────────────── случайность ─────────────────────────

interface Rng {
  readonly next: () => number;
  readonly int: (lo: number, hi: number) => number;
}

/** FNV-1a: сид из строки. */
function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** mulberry32 — маленький детерминированный генератор. */
function makeRng(seed: string): Rng {
  let a = hashSeed(seed);
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)) };
}

// ───────────────────────── геометрия и позиции ─────────────────────────

function coordOf(variant: Variant, n: number): { col: number; row: number } {
  return numToCoord(boardSize(variant), n);
}

/** Ряд поля, считая от своего края (1 — свой первый ряд). */
function relRow(variant: Variant, color: Color, n: number): number {
  const row = coordOf(variant, n).row;
  return color === 'white' ? row : boardSize(variant) + 1 - row;
}

function stepDistance(variant: Variant, a: number, b: number): number {
  return Math.abs(coordOf(variant, a).row - coordOf(variant, b).row);
}

/** Полоса доски по колонке (левая, центр, правая) — чтобы задачи были в разных местах. */
function bandOf(variant: Variant, n: number): number {
  return Math.min(2, Math.floor((coordOf(variant, n).col * 3) / boardSize(variant)));
}

interface Group {
  readonly color: Color;
  readonly king: boolean;
  readonly count: number;
  /** Допустимые ряды от своего края (для простых и для «наводки» генератора). */
  readonly rows?: readonly [number, number];
}

function squareAllowed(variant: Variant, g: Group, n: number): boolean {
  if (!g.king && isPromotionSquare(variant, g.color, n)) return false;
  if (!g.rows) return true;
  const r = relRow(variant, g.color, n);
  return r >= g.rows[0] && r <= g.rows[1];
}

/** Случайная позиция из групп фигур; null — если для группы не нашлось полей. */
function randomPosition(variant: Variant, turn: Color, groups: readonly Group[], rng: Rng): Position | null {
  const pieces = new Map<number, Piece>();
  const total = squareCount(variant);
  for (const g of groups) {
    const free = Array.from({ length: total }, (_, i) => i + 1).filter(
      (n) => !pieces.has(n) && squareAllowed(variant, g, n),
    );
    for (let k = 0; k < g.count; k += 1) {
      if (free.length === 0) return null;
      const [n] = free.splice(rng.int(0, free.length - 1), 1);
      pieces.set(n!, { color: g.color, king: g.king });
    }
  }
  return { variant, turn, pieces };
}

function countOf(pos: Position, color: Color): number {
  return [...pos.pieces.values()].filter((p) => p.color === color).length;
}

function hasQuietMove(pos: Position, n: number, piece: Piece): boolean {
  return raysFrom(pos.variant, n).some((ray, d) => {
    if (!piece.king && !isForward(piece.color, DIRS[d]!)) return false;
    const first = ray[0];
    return first !== undefined && !pos.pieces.has(first);
  });
}

/** Ход представлен в ядре одним путём (иначе запись хода могла бы не совпасть с вводом ученика). */
function singlePath(pos: Position, m: Move): boolean {
  const k = moveKey(m);
  return legalSequences(pos).filter((s) => moveKey(s) === k).length === 1;
}

function text(pos: Position, m: Move): string {
  return moveToText(pos.variant, m, 'algebraic');
}

// ───────────────────────── упражнения на правила ─────────────────────────

/** Кандидат: позиция, линия решения и признаки для рейтинга и текста. */
interface Candidate {
  readonly pos: Position;
  readonly line: readonly Move[];
  /** Для комбинации — сколько шашек выиграно; для правил — сколько взято. */
  readonly gain: number;
}

/** Единственный легальный ход, без вариантов пути. */
function onlyMove(pos: Position): Move | null {
  const legal = legalMoves(pos);
  const m = legal[0];
  return legal.length === 1 && m && singlePath(pos, m) ? m : null;
}

function pieceAt(pos: Position, n: number): Piece {
  const p = pos.pieces.get(n);
  if (!p) throw new Error(`На поле ${n} нет фигуры`);
  return p;
}

function checkMustCapture(pos: Position): Move | null {
  const m = onlyMove(pos);
  if (!m || m.captured.length !== 1 || pieceAt(pos, m.from).king) return null;
  const quietOthers = [...pos.pieces.entries()].filter(
    ([n, p]) => p.color === pos.turn && n !== m.from && hasQuietMove(pos, n, p),
  );
  return quietOthers.length >= 2 ? m : null;
}

function checkMultiCapture(pos: Position): Move | null {
  const m = onlyMove(pos);
  if (!m || m.captured.length < 2 || m.promotes || pieceAt(pos, m.from).king) return null;
  return m;
}

function checkKingCapture(pos: Position): Move | null {
  const m = onlyMove(pos);
  const first = m?.captured[0];
  if (!m || first === undefined || !pieceAt(pos, m.from).king) return null;
  // «Издалека»: дамка стоит не вплотную к первой взятой шашке.
  return stepDistance(pos.variant, m.from, first) >= 2 ? m : null;
}

/** Русские: простая доходит до последнего ряда посреди взятия и продолжает бить как дамка (6.1.5.15). */
function checkPromotionCapture(pos: Position): Move | null {
  const m = onlyMove(pos);
  if (!m || !m.promotes || pieceAt(pos, m.from).king) return null;
  const squares = [m.from, ...m.path];
  const at = m.path.findIndex((n) => isPromotionSquare(pos.variant, pos.turn, n));
  if (at < 0 || at >= m.path.length - 1) return null;
  // После превращения хотя бы один отрезок — не прыжок простой (через одно поле), а ход дамки.
  const after = squares.slice(at + 1);
  const kingLike = after.slice(1).some((n, i) => stepDistance(pos.variant, after[i]!, n) !== 2);
  return kingLike ? m : null;
}

/** Международные: без правила большинства было бы несколько взятий разной длины (FMJD 4.13). */
function checkMajority(pos: Position): Move | null {
  const m = onlyMove(pos);
  if (!m || m.captured.length < 2) return null;
  const sizes = new Set(allCaptureSequences(pos).map((s) => s.captured.length));
  const smaller = allCaptureSequences(pos).filter((s) => s.captured.length < m.captured.length);
  return sizes.size >= 2 && smaller.length > 0 ? m : null;
}

const RULE_CHECKS: Readonly<Record<Exclude<Kind, 'combination'>, (pos: Position) => Move | null>> = {
  'must-capture': checkMustCapture,
  'multi-capture': checkMultiCapture,
  'king-capture': checkKingCapture,
  'promotion-capture': checkPromotionCapture,
  majority: checkMajority,
};

// ───────────────────────── комбинация: перебор на 4 полухода ─────────────────────────

function material(pos: Position, side: Color): number {
  return countOf(pos, side) - countOf(pos, side === 'white' ? 'black' : 'white');
}

/** После хода ученика: худший для него ответ соперника (учитывает немедленное отыгрывание). */
function secureGain(start: Position, p3: Position, side: Color): number {
  const replies = legalMoves(p3);
  if (replies.length === 0) return WIN;
  const base = material(start, side);
  return Math.min(...replies.map((r) => material(applyMove(p3, r), side) - base));
}

function bestThird(start: Position, p2: Position, side: Color): number {
  const moves = legalMoves(p2);
  if (moves.length === 0) return -WIN;
  return Math.max(...moves.map((m) => secureGain(start, applyMove(p2, m), side)));
}

/** Гарантированный выигрыш после первого хода ученика: любой ответ соперника, лучший ответ ученика. */
function firstMoveValue(start: Position, m1: Move): number {
  const p1 = applyMove(start, m1);
  const replies = legalMoves(p1);
  if (replies.length === 0) return WIN;
  return Math.min(...replies.map((r) => bestThird(start, applyMove(p1, r), start.turn)));
}

/** Третий полуход: единственный ход ученика, достигающий цели. */
function uniqueThird(start: Position, p2: Position): Move | null {
  const good = legalMoves(p2).filter((m) => secureGain(start, applyMove(p2, m), start.turn) >= GOAL_GAIN);
  const m = good[0];
  return good.length === 1 && m && m.captured.length >= 2 && singlePath(p2, m) ? m : null;
}

/** Линия «тихий ход — вынужденное взятие соперника — удар ученика», если она одна достигает цели. */
function checkCombination(pos: Position): Candidate | null {
  const legal = legalMoves(pos);
  if (legal.length < 3 || legal.some((m) => m.captured.length > 0)) return null;
  for (const m1 of legal) {
    const line = forcedLine(pos, m1);
    if (!line) continue;
    const others = legal.filter((m) => m !== m1);
    if (others.some((m) => firstMoveValue(pos, m) >= GOAL_GAIN)) return null;
    const p3 = line.reduce((p, m) => applyMove(p, m), pos);
    const gain = secureGain(pos, p3, pos.turn);
    // Соперник без ходов (WIN) — в тексте задачи пишем реальный счёт фигур, а не условную победу.
    return { pos, line, gain: gain >= WIN ? material(p3, pos.turn) - material(pos, pos.turn) : gain };
  }
  return null;
}

/** Жертва: первый ход тихий и без превращения, соперник обязан взять именно отданную шашку. */
function forcedLine(pos: Position, m1: Move): Move[] | null {
  if (m1.promotes) return null;
  const p1 = applyMove(pos, m1);
  const reply = onlyMove(p1);
  if (!reply || !reply.captured.includes(m1.to)) return null;
  const p2 = applyMove(p1, reply);
  const m3 = uniqueThird(pos, p2);
  return m3 ? [m1, reply, m3] : null;
}

// ───────────────────────── состав позиций по видам ─────────────────────────

function groupsFor(kind: Kind, variant: Variant, rng: Rng): Group[] {
  const big = variant === 'international';
  const n = (lo: number, hi: number): number => rng.int(lo, hi + (big ? 1 : 0));
  const size = boardSize(variant);
  switch (kind) {
    case 'must-capture':
      return [{ color: 'white', king: false, count: n(3, 6) }, { color: 'black', king: false, count: n(3, 6) }];
    case 'multi-capture':
    case 'majority':
      return [{ color: 'white', king: false, count: n(3, 6) }, { color: 'black', king: false, count: n(4, 8) }];
    case 'king-capture':
      return [
        { color: 'white', king: true, count: 1 },
        { color: 'white', king: false, count: n(2, 4) },
        { color: 'black', king: false, count: n(3, 6) },
      ];
    case 'promotion-capture':
      return [
        { color: 'white', king: false, count: 1, rows: [size - 4, size - 2] },
        { color: 'white', king: false, count: n(2, 4) },
        { color: 'black', king: false, count: n(3, 5), rows: [1, size / 2] },
      ];
    case 'combination':
      return [
        { color: 'white', king: false, count: n(5, 9), rows: [1, size - 2] },
        { color: 'black', king: false, count: n(5, 9), rows: [1, size - 2] },
      ];
  }
}

function findCandidate(kind: Kind, pos: Position): Candidate | null {
  if (kind === 'combination') return checkCombination(pos);
  const m = RULE_CHECKS[kind](pos);
  return m ? { pos, line: [m], gain: m.captured.length } : null;
}

/** Набор кандидатов вида: разные позиции, разные первые ходы, поровну по полосам доски. */
function generateKind(variant: Variant, kind: Kind, seen: Set<string>): Candidate[] {
  const rng = makeRng(`${SEED}:${variant}:${kind}`);
  const target = TARGET[kind];
  const quota = Math.ceil(target / 3);
  const bands = [0, 0, 0];
  const firstMoves = new Set<string>();
  const out: Candidate[] = [];
  for (let i = 0; i < ATTEMPTS[kind] && out.length < target; i += 1) {
    const pos = randomPosition(variant, 'white', groupsFor(kind, variant, rng), rng);
    const cand = pos ? findCandidate(kind, pos) : null;
    const first = cand?.line[0];
    if (!cand || !first) continue;
    const fen = toFen(cand.pos);
    const band = bandOf(variant, first.from);
    const firstText = text(cand.pos, first);
    // Вторая половина попыток — без квоты по полосам, чтобы редкие виды добрали количество.
    const overQuota = bands[band]! >= quota && i < ATTEMPTS[kind] / 2;
    if (seen.has(fen) || firstMoves.has(firstText) || overQuota) continue;
    seen.add(fen);
    firstMoves.add(firstText);
    bands[band]! += 1;
    out.push(cand);
  }
  return out;
}

// ───────────────────────── тексты и рейтинг ─────────────────────────

const SIDE: Readonly<Record<Color, { nom: string; gen: string }>> = {
  white: { nom: 'Белые', gen: 'белых' },
  black: { nom: 'Чёрные', gen: 'чёрных' },
};

const COUNT_WORDS = ['', 'одну', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь'];

/** «одну шашку», «две шашки», «пять шашек». */
function piecesText(n: number): string {
  const word = COUNT_WORDS[n] ?? String(n);
  const noun = n === 1 ? 'шашку' : n <= 4 ? 'шашки' : 'шашек';
  return `${word} ${noun}`;
}

function taskText(kind: Kind, variant: Variant, side: Color, cand: Candidate, index: number): string {
  const s = SIDE[side];
  const russian = variant === 'russian';
  switch (kind) {
    case 'must-capture':
      return [
        `Ход ${s.gen}. Бить обязательно — найдите взятие.`,
        `${s.nom} ходят. Одна шашка обязана бить: найдите её и сделайте взятие.`,
        `Бить обязательно, даже если хочется сделать другой ход. Найдите взятие.`,
      ][index % 3]!;
    case 'multi-capture':
      return russian
        ? `Ход ${s.gen}. Бить обязательно, и взятие нельзя прерывать. Снимите за один ход ${piecesText(cand.gain)}.`
        : `Ход ${s.gen}. Бить нужно наибольшее число шашек: снимите за один ход ${piecesText(cand.gain)}.`;
    case 'king-capture':
      return cand.gain === 1
        ? `Ход ${s.gen}. Дамка бьёт издалека: ей не нужно стоять вплотную. Найдите взятие дамкой.`
        : `Ход ${s.gen}. Дамка бьёт издалека и продолжает бить. Снимите дамкой ${piecesText(cand.gain)}.`;
    case 'promotion-capture':
      return `Ход ${s.gen}. Простая станет дамкой прямо во время взятия и продолжит бить уже как дамка. Найдите весь путь.`;
    case 'majority':
      return `Ход ${s.gen}. Бить нужно наибольшее число шашек. Найдите взятие, которое снимает ${piecesText(cand.gain)}.`;
    case 'combination':
      return `${s.nom} начинают и выигрывают ${piecesText(Math.min(cand.gain, 4)).replace('одну ', '')}.`;
  }
}

const HINTS: Readonly<Record<Kind, string>> = {
  'must-capture': 'Ищите шашку соперника вплотную к своей, за которой свободное поле. Не забудьте, что простая бьёт и назад.',
  'multi-capture': 'После каждого прыжка смотрите снова: если с нового поля можно бить, бьющая шашка обязана продолжать.',
  'king-capture': 'Проследите все четыре диагонали дамки до первой шашки соперника и проверьте, свободно ли поле за ней.',
  'promotion-capture': 'Сначала найдите взятие, которое приводит простую на последний ряд. Дальше она бьёт как дамка — на любое расстояние.',
  majority: 'Сосчитайте, сколько шашек снимает каждое взятие. Брать можно только там, где их больше всего.',
  combination: 'Бить обязательно и сопернику. Какую шашку отдать, чтобы после его взятия у вас открылся удар сразу по нескольким?',
};

const RATING: Readonly<Record<Kind, { base: number; per: number; lo: number; hi: number }>> = {
  'must-capture': { base: 600, per: 0, lo: 600, hi: 700 },
  'multi-capture': { base: 690, per: 40, lo: 680, hi: 820 },
  'king-capture': { base: 760, per: 40, lo: 740, hi: 880 },
  'promotion-capture': { base: 820, per: 30, lo: 800, hi: 900 },
  majority: { base: 800, per: 40, lo: 780, hi: 900 },
  combination: { base: 1060, per: 60, lo: 1000, hi: 1300 },
};

/** Оценка вручную по виду; поправки — за число взятых, число своих фигур и мелкий детерминированный разброс. */
function ratingOf(kind: Kind, cand: Candidate, rng: Rng): number {
  const r = RATING[kind];
  const extraTaken = kind === 'combination' ? (cand.line[2]?.captured.length ?? 2) - 2 : Math.max(0, cand.gain - 1);
  const crowd = countOf(cand.pos, cand.pos.turn) * 5;
  const raw = r.base + r.per * extraTaken + crowd + rng.int(-2, 2) * 10;
  return Math.max(r.lo, Math.min(r.hi, Math.round(raw / 10) * 10));
}

function lineTexts(pos: Position, line: readonly Move[]): string[] {
  const out: string[] = [];
  line.reduce((p, m) => {
    out.push(text(p, m));
    return applyMove(p, m);
  }, pos);
  return out;
}

function toPuzzle(variant: Variant, kind: Kind, index: number, cand: Candidate, rng: Rng): DraughtsPuzzle {
  return {
    id: `gen:${variant}:${kind}:${String(index + 1).padStart(3, '0')}`,
    game: variant,
    fen: toFen(cand.pos),
    solution: lineTexts(cand.pos, cand.line),
    rating: ratingOf(kind, cand, rng),
    motif: kind,
    task: taskText(kind, variant, cand.pos.turn, cand, index),
    hint: HINTS[kind],
    source: { kind: 'generated' },
  };
}

// ───────────────────────── задача из макета ─────────────────────────

const DESIGN: Readonly<Record<Variant, { white: readonly string[]; black: readonly string[] }>> = {
  russian: { white: ['a1', 'b2', 'c3', 'g1'], black: ['a5', 'e5', 'h6'] },
  international: { white: ['a1', 'b2', 'c3', 'g1', 'i3'], black: ['a5', 'e5', 'h8', 'j8'] },
};
const DESIGN_SOLUTION = ['c3-b4', 'a5:c3', 'b2:d4:f6'];

/** Задача из Puzzle.dc.html. Проходит ту же проверку однозначности, что и комбинации; иначе сборка падает. */
function designPuzzle(variant: Variant): DraughtsPuzzle {
  const d = DESIGN[variant];
  const pos = parseFen(variant, fenFromAlgebraic(variant, 'W', d.white, d.black));
  const cand = checkCombination(pos);
  const solution = cand ? lineTexts(pos, cand.line) : [];
  if (!cand || solution.join(' ') !== DESIGN_SOLUTION.join(' ')) {
    throw new Error(`Задача из макета (${variant}) не прошла проверку: ${solution.join(' ')}`);
  }
  return {
    id: `design:${variant}:1`,
    game: variant,
    fen: toFen(pos),
    solution,
    rating: 1000,
    motif: 'sacrifice-double',
    task: 'Белые начинают и выигрывают шашку.',
    hint: `Бить обязательно. Отдайте шашку так, чтобы чёрная встала на ${variant === 'russian' ? 'c3' : algToSquare(variant, 'c3')}.`,
    source: { kind: 'design' },
  };
}

// ───────────────────────── сборка ─────────────────────────

function buildVariant(variant: Variant): { puzzles: DraughtsPuzzle[]; counts: Record<string, number> } {
  const seen = new Set<string>();
  const design = designPuzzle(variant);
  seen.add(design.fen);
  const counts: Record<string, number> = {};
  const generated = KINDS[variant].flatMap((kind) => {
    const cands = generateKind(variant, kind, seen);
    counts[kind] = cands.length;
    const rng = makeRng(`${SEED}:${variant}:${kind}:rating`);
    return cands.map((c, i) => toPuzzle(variant, kind, i, c, rng));
  });
  const puzzles = [design, ...generated];
  const unknown = puzzles.find((p) => !(p.motif in DRAUGHTS_MOTIFS));
  if (unknown) throw new Error(`Нет мотива «${unknown.motif}» в DRAUGHTS_MOTIFS`);
  return { puzzles, counts };
}

/** Компактный JSON: одна задача — одна строка (удобно смотреть разницу между сборками). */
function serialize(puzzles: readonly DraughtsPuzzle[]): string {
  return `[\n${puzzles.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`;
}

function main(): void {
  const dataDir = resolve(dirname(fileURLToPath(import.meta.url)), '../src/puzzles/data');
  for (const variant of ['russian', 'international'] as const) {
    const started = Date.now();
    const { puzzles, counts } = buildVariant(variant);
    writeFileSync(resolve(dataDir, `${variant}.json`), serialize(puzzles));
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`${variant}: ${puzzles.length} задач за ${seconds} с`, counts);
  }
}

main();
