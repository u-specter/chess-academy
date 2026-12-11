/**
 * V3 (решение) и V4 (утверждения) — CONTRACT.md, «Правила проверки». Только Node.
 *
 * Глубины (полуходы) выбраны так, чтобы приёмочные тесты шли < 60 с; записываются в `by`:
 * - шахматы, V3 и mate/only-move: Stockfish depth 18, Threads 1, Hash 64;
 * - шахматы, material: розыгрыш — Stockfish depth 16 за обе стороны, 18 полуходов после хода
 *   ученика, затем до 8 полуходов, пока позиция не тихая (шах или движок берёт/превращает);
 * - шашки, V3 и mate/only-move: свой перебор на 8 полуходов, контроль на 6 — если выводы на двух
 *   глубинах расходятся, ставим 'unverifiable'. Полная доска 10×10 на глубине 8 — около 2 с на позицию,
 *   на глубине 10 — около 15 с, поэтому по умолчанию 8;
 * - шашки, material: перебор на 6 полуходов за обе стороны, 18 полуходов, затем пока есть взятия.
 *   Материал считается по доске (простая 1, дамка 3). Если розыгрыш кончился победой стороны
 *   (шахматы — мат; шашки — у соперника нет фигур или ходов), утверждение выполнено: иначе итог
 *   зависел бы от того, успела ли сторона провести дамку до последнего взятия.
 * Сбой движка — 'unverifiable' (урок не виноват); нелегальный ход и неверное утверждение — 'fail'.
 */
import { Chess, type Move as ChessMove } from 'chess.js';
import { sanToRu } from '../../chess/notation';
import { applyMove, moveKey, parseFen, squareToAlg } from '../../draughts';
import type { Move as DraughtsMove, Position, Variant } from '../../draughts';
import type { GameId } from '../../puzzles/types';
import type { CheckResult, Claim, LessonStep } from '../types';
import {
  bestMove,
  findMove,
  materialBalance,
  moveText,
  normalizeScore,
  pliesToResult,
  searchRoot,
  type SearchResult,
  WIN,
} from './draughts-search';
import type { EngineLine, StockfishEngine } from './stockfish';

export interface SolveDepths {
  readonly chess: number;
  readonly chessPlayout: number;
  readonly playoutPlies: number;
  readonly quietExtension: number;
  readonly draughts: number;
  readonly draughtsConfirm: number;
  readonly draughtsPlayout: number;
}

export const DEFAULT_DEPTHS: SolveDepths = {
  chess: 18,
  chessPlayout: 16,
  playoutPlies: 18,
  quietExtension: 8,
  draughts: 8,
  draughtsConfirm: 6,
  draughtsPlayout: 6,
};

export interface Engines {
  /** null — нет движка: шахматные V3/V4 → 'unverifiable'. */
  readonly stockfish: StockfishEngine | null;
  /** Переопределение глубин (по умолчанию DEFAULT_DEPTHS). */
  readonly depths?: Partial<SolveDepths>;
}

/** Ответ соперника считается лучшей защитой, если хуже лучшего не больше чем на столько. */
export const OPPONENT_TOLERANCE_CP = 30;
/** Ход ученика с оценкой не хуже лучшего на столько считается равным лучшему (шум поиска). */
export const STUDENT_TOLERANCE_CP = 10;
/** only-move: второй ход хуже лучшего не меньше чем на столько. */
export const ONLY_MOVE_MARGIN_CP = 150;
/** only-move в шашках: второй ход хуже хотя бы на одну простую. */
export const DRAUGHTS_ONLY_MOVE_MARGIN = 1;

const MATE_BASE = 100_000;
const NO_ENGINE_NOTE = 'Stockfish не найден: шахматная проверка движком не выполнялась';

type Verdict = CheckResult['result'];
interface Part {
  readonly result: Verdict;
  readonly note: string;
}

function depthsOf(engines: Engines): SolveDepths {
  return { ...DEFAULT_DEPTHS, ...engines.depths };
}

function combine(id: CheckResult['id'], by: string, parts: readonly Part[]): CheckResult {
  const result: Verdict = parts.some((p) => p.result === 'fail')
    ? 'fail'
    : parts.some((p) => p.result === 'unverifiable')
      ? 'unverifiable'
      : 'pass';
  const notes = parts.filter((p) => p.result !== 'pass' || parts.length === 1).map((p) => p.note);
  const note = (notes.length > 0 ? notes : parts.map((p) => p.note)).join('; ');
  return { id, result, by, note };
}

function failure(id: CheckResult['id'], by: string, e: unknown): CheckResult {
  const why = e instanceof Error ? e.message : String(e);
  // Сбой движка или перебора — не вина урока: 'unverifiable', а не 'fail'.
  return { id, result: 'unverifiable', by, note: `проверка не выполнена: ${why}` };
}

// ───────────────────────────── шахматы: общее ─────────────────────────────

const PIECE_VALUE: Readonly<Record<string, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_NAME: Readonly<Record<string, string>> = {
  p: 'пешка',
  n: 'конь',
  b: 'слон',
  r: 'ладья',
  q: 'ферзь',
  k: 'король',
};

/** Единая шкала: мат > любой оценки в сантипешках; быстрый мат лучше медленного. */
export function lineValue(l: EngineLine): number {
  if (l.mate === undefined) return l.scoreCp ?? 0;
  if (l.mate > 0) return MATE_BASE - l.mate;
  return -MATE_BASE - l.mate;
}

/** Оценка словами для заметок: «+1,52», «мат в 2», «получает мат в 3». */
export function describeScore(l: EngineLine): string {
  if (l.mate !== undefined) return l.mate > 0 ? `мат в ${l.mate}` : `получает мат в ${Math.abs(l.mate)}`;
  const cp = l.scoreCp ?? 0;
  const sign = cp > 0 ? '+' : cp < 0 ? '−' : '';
  return `${sign}${(Math.abs(cp) / 100).toFixed(2).replace('.', ',')}`;
}

function chessBalance(c: Chess): number {
  let sum = 0;
  for (const sq of c.board().flat()) {
    if (sq) sum += (sq.color === 'w' ? 1 : -1) * (PIECE_VALUE[sq.type] ?? 0);
  }
  return sum;
}

function applyUci(c: Chess, uci: string): ChessMove | null {
  try {
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
  } catch {
    return null;
  }
}

/** Ходы с номерами: «1.Кc7+ Крd7 2.Кxa8». fen — позиция перед первым ходом. */
export function numberedRu(fen: string, sans: readonly string[]): string {
  const fields = fen.split(' ');
  let n = Number(fields[5] ?? '1') || 1;
  let white = fields[1] !== 'b';
  const out: string[] = [];
  sans.forEach((san, i) => {
    if (white) out.push(`${n}.${sanToRu(san)}`);
    else out.push(i === 0 ? `${n}…${sanToRu(san)}` : sanToRu(san));
    if (!white) n += 1;
    white = !white;
  });
  return out.join(' ');
}

/** Линия движка (UCI) по-русски, не длиннее maxPlies. */
export function pvToRu(fen: string, pv: readonly string[], maxPlies = 8): string {
  const c = new Chess(fen);
  const sans: string[] = [];
  for (const uci of pv.slice(0, maxPlies)) {
    const mv = applyUci(c, uci);
    if (!mv) break;
    sans.push(mv.san);
  }
  return numberedRu(fen, sans) + (pv.length > maxPlies ? ' …' : '');
}

function moveRu(fen: string, uci: string): string {
  return pvToRu(fen, [uci], 1);
}

async function bestLine(sf: StockfishEngine, fen: string, depth: number): Promise<EngineLine | null> {
  const lines = await sf.analyse(fen, { multipv: 1, depth });
  return lines[0] ?? null;
}

async function scoreOf(sf: StockfishEngine, fen: string, uci: string, depth: number): Promise<EngineLine | null> {
  const lines = await sf.analyse(fen, { multipv: 1, depth, searchmoves: [uci] });
  return lines[0] ?? null;
}

// ───────────────────────────── шахматы: V3 ─────────────────────────────

function studentOk(best: EngineLine, played: EngineLine, uci: string, acceptAnyMate: boolean): boolean {
  if (best.move === uci) return true;
  if (acceptAnyMate && played.mate !== undefined && played.mate > 0) return true;
  if (best.mate !== undefined || played.mate !== undefined) return best.mate === played.mate;
  return lineValue(played) >= lineValue(best) - STUDENT_TOLERANCE_CP;
}

function opponentOk(best: EngineLine, played: EngineLine, uci: string): boolean {
  if (best.move === uci) return true;
  if (best.mate !== undefined || played.mate !== undefined) {
    return best.mate === played.mate || lineValue(played) >= lineValue(best);
  }
  return lineValue(played) >= lineValue(best) - OPPONENT_TOLERANCE_CP;
}

function plyNote(fen: string, uci: string, best: EngineLine, played: EngineLine, student: boolean): string {
  const mine = `${moveRu(fen, uci)} (${describeScore(played)})`;
  const engine = `${moveRu(fen, best.move)} (${describeScore(best)})`;
  const what = student ? `ход ${mine} не лучший` : `ответ ${mine} — не лучшая защита`;
  return `${what}: движок предпочитает ${engine}, линия ${pvToRu(fen, best.pv)}`;
}

async function checkChessPly(
  sf: StockfishEngine,
  fen: string,
  uci: string,
  ctx: { student: boolean; acceptAnyMate: boolean; depth: number },
): Promise<Part | null> {
  const best = await bestLine(sf, fen, ctx.depth);
  if (!best) return { result: 'fail', note: `после ${fen} ходов нет, а линия продолжается ходом ${uci}` };
  const played = best.move === uci ? best : await scoreOf(sf, fen, uci, ctx.depth);
  if (!played) return { result: 'fail', note: `ход ${uci} нелегален в позиции ${fen}` };
  const ok = ctx.student ? studentOk(best, played, uci, ctx.acceptAnyMate) : opponentOk(best, played, uci);
  return ok ? null : { result: 'fail', note: plyNote(fen, uci, best, played, ctx.student) };
}

async function checkChessLine(
  sf: StockfishEngine,
  fen: string,
  line: { readonly line: readonly string[]; readonly acceptAnyMate?: boolean },
  depth: number,
): Promise<Part> {
  const c = new Chess(fen);
  for (const [i, uci] of line.line.entries()) {
    const ctx = { student: i % 2 === 0, acceptAnyMate: line.acceptAnyMate === true, depth };
    const bad = await checkChessPly(sf, c.fen(), uci, ctx);
    if (bad) return bad;
    if (!applyUci(c, uci)) return { result: 'fail', note: `ход ${uci} нелегален` };
  }
  return { result: 'pass', note: `линия ${numberedRu(fen, c.history())} — лучшие ходы обеих сторон` };
}

async function chessSolution(step: LessonStep, sf: StockfishEngine, d: SolveDepths): Promise<CheckResult> {
  const by = sf.label(d.chess);
  try {
    const parts: Part[] = [];
    for (const line of step.expected) parts.push(await checkChessLine(sf, step.position.value, line, d.chess));
    return combine('V3-solution', by, parts);
  } catch (e) {
    return failure('V3-solution', by, e);
  }
}

// ───────────────────────────── шахматы: V4 ─────────────────────────────

async function chessMateClaim(step: LessonStep, moves: number, sf: StockfishEngine, depth: number): Promise<Part> {
  const fen = step.position.value;
  const first = step.expected[0]?.line[0];
  const line = first ? await scoreOf(sf, fen, first, depth) : await bestLine(sf, fen, depth);
  const claim = `утверждение «мат в ${moves}»`;
  if (!line) return { result: 'fail', note: `${claim} неверно: в позиции нет ходов` };
  const ok = line.mate !== undefined && line.mate > 0 && line.mate <= moves;
  const how = `${describeScore(line)}, линия ${pvToRu(fen, line.pv)}`;
  return ok
    ? { result: 'pass', note: `мат в ${line.mate} при лучшей защите: ${pvToRu(fen, line.pv)}` }
    : { result: 'fail', note: `${claim} неверно: движок даёт ${how}` };
}

function onlyMoveVerdict(fen: string, first: string | undefined, lines: readonly EngineLine[]): Part {
  const [best, second] = lines;
  if (!best) return { result: 'fail', note: 'утверждение «единственный ход» неверно: в позиции нет ходов' };
  if (first && best.move !== first) {
    const note = `утверждение «единственный ход» неверно: движок предпочитает ${moveRu(fen, best.move)} (${describeScore(best)})`;
    return { result: 'fail', note };
  }
  if (!second) return { result: 'pass', note: `${moveRu(fen, best.move)} — единственный легальный ход` };
  const bestMates = best.mate !== undefined && best.mate > 0;
  const secondMates = second.mate !== undefined && second.mate > 0;
  const gap = lineValue(best) - lineValue(second);
  const ok = bestMates ? !secondMates : gap >= ONLY_MOVE_MARGIN_CP;
  const pair = `${moveRu(fen, best.move)} (${describeScore(best)}), второй ${moveRu(fen, second.move)} (${describeScore(second)})`;
  return ok
    ? { result: 'pass', note: `единственный ход: ${pair}` }
    : { result: 'fail', note: `утверждение «единственный ход» неверно: ${pair}` };
}

interface CaptureEvent {
  /** Кто взял: 'w' | 'b'. */
  readonly by: 'w' | 'b';
  /** 'ладья a8', 'простая h4'; при превращении — новая фигура и поле. */
  readonly what: string;
  /** true — не взятие, а превращение (пешка в фигуру, простая в дамку). */
  readonly promotion?: boolean;
}

/** Розыгрыш для утверждения material: баланс белых до и после, кто выиграл партию, линия. */
interface Playout {
  readonly startBalance: number;
  readonly endBalance: number;
  readonly winner: 'w' | 'b' | null;
  readonly line: string;
  readonly events: readonly CaptureEvent[];
  readonly plies: number;
  readonly truncated: boolean;
  readonly by: string;
}

interface ChessPlayoutState {
  readonly chess: Chess;
  readonly sans: string[];
  readonly events: CaptureEvent[];
  /** Номер полухода последнего взятия или превращения (для краткой линии в заметке). */
  lastEvent: number;
}

function recordChess(s: ChessPlayoutState, mv: ChessMove): void {
  s.sans.push(mv.san);
  if (mv.captured) s.events.push({ by: mv.color, what: `${PIECE_NAME[mv.captured] ?? mv.captured} ${mv.to}` });
  if (mv.promotion) {
    s.events.push({ by: mv.color, what: `${PIECE_NAME[mv.promotion] ?? mv.promotion} ${mv.to}`, promotion: true });
  }
  if (mv.captured || mv.promotion) s.lastEvent = s.sans.length;
}

/** Тихо: нет шаха, и ход движка — не взятие и не превращение. */
function chessQuiet(c: Chess, uci: string): boolean {
  if (c.inCheck()) return false;
  const probe = new Chess(c.fen());
  const mv = applyUci(probe, uci);
  return !mv || (!mv.captured && !mv.promotion);
}

async function chessPlayout(fen: string, first: string | undefined, sf: StockfishEngine, d: SolveDepths): Promise<Playout> {
  const s: ChessPlayoutState = { chess: new Chess(fen), sans: [], events: [], lastEvent: 0 };
  const startBalance = chessBalance(s.chess);
  if (first) {
    const mv = applyUci(s.chess, first);
    if (!mv) throw new Error(`ход ${first} нелегален`);
    recordChess(s, mv);
  }
  const forced = s.sans.length;
  let truncated = false;
  while (!s.chess.isGameOver()) {
    const done = s.sans.length - forced;
    const best = await bestLine(sf, s.chess.fen(), d.chessPlayout);
    if (!best || (done >= d.playoutPlies && chessQuiet(s.chess, best.move))) break;
    if (done >= d.playoutPlies + d.quietExtension) {
      truncated = true;
      break;
    }
    const mv = applyUci(s.chess, best.move);
    if (!mv) throw new Error(`движок предложил нелегальный ход ${best.move}`);
    recordChess(s, mv);
  }
  const winner = s.chess.isCheckmate() ? (s.chess.turn() === 'w' ? 'b' : 'w') : null;
  const shown = Math.max(s.lastEvent, Math.min(4, s.sans.length));
  const line = numberedRu(fen, s.sans.slice(0, shown)) + (shown < s.sans.length ? ' …' : '');
  const by = `${sf.label(d.chessPlayout)}, розыгрыш ${d.playoutPlies} полуходов за обе стороны`;
  const endBalance = chessBalance(s.chess);
  return { startBalance, endBalance, winner, line, events: s.events, plies: s.sans.length, truncated, by };
}

// ───────────────────────────── material: общее ─────────────────────────────

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0';
}

function eventsNote(p: Playout, side: 'w' | 'b'): string {
  const list = (mine: boolean, promo: boolean): string =>
    p.events.filter((e) => (e.by === side) === mine && (e.promotion === true) === promo).map((e) => e.what).join(', ');
  const parts = [
    ['выиграно', list(true, false)],
    ['потеряно', list(false, false)],
    ['превращение', list(true, true)],
    ['превращение у соперника', list(false, true)],
  ].filter(([, text]) => text !== '');
  return parts.length === 0 ? 'взятий нет' : parts.map(([label, text]) => `${label}: ${text}`).join('; ');
}

/** Утверждение material по готовому розыгрышу. Победа стороны (мат, у соперника нет фигур или ходов) — выполнено. */
function materialVerdict(p: Playout, claim: { side: 'w' | 'b'; atLeast: number }): Part {
  const gain = (p.endBalance - p.startBalance) * (claim.side === 'w' ? 1 : -1);
  const head = `утверждение «выигрыш ≥ ${claim.atLeast}»`;
  const tail = `после ${p.line} итог ${signed(gain)} (${eventsNote(p, claim.side)})`;
  if (p.winner === claim.side) return { result: 'pass', note: `партия выиграна: ${p.line} (${eventsNote(p, claim.side)})` };
  if (p.winner !== null && p.winner !== claim.side) {
    return { result: 'fail', note: `${head} неверно: сторона проигрывает партию — ${p.line}` };
  }
  if (gain >= claim.atLeast) return { result: 'pass', note: `${tail}` };
  const unsure = p.truncated ? ' (розыгрыш оборван на незаконченных взятиях)' : '';
  return { result: p.truncated ? 'unverifiable' : 'fail', note: `${head} неверно: ${tail}${unsure}` };
}

const playoutCache = new WeakMap<LessonStep, Map<string, Promise<Playout>>>();

/** Розыгрыш один на шаг: утверждения «≥ 5» и «≥ 2» не платят за него дважды. */
function cachedPlayout(step: LessonStep, key: string, make: () => Promise<Playout>): Promise<Playout> {
  const byKey = playoutCache.get(step) ?? new Map<string, Promise<Playout>>();
  if (!playoutCache.has(step)) playoutCache.set(step, byKey);
  const hit = byKey.get(key);
  if (hit) return hit;
  const created = make();
  byKey.set(key, created);
  created.catch(() => byKey.delete(key));
  return created;
}

async function chessClaim(step: LessonStep, claim: Claim, sf: StockfishEngine, d: SolveDepths): Promise<Part> {
  const fen = step.position.value;
  const first = step.expected[0]?.line[0];
  if (claim.kind === 'mate') return chessMateClaim(step, claim.moves, sf, d.chess);
  if (claim.kind === 'only-move') {
    return onlyMoveVerdict(fen, first, await sf.analyse(fen, { multipv: 2, depth: d.chess }));
  }
  if (first && !applyUci(new Chess(fen), first)) return { result: 'fail', note: `ход ${first} нелегален` };
  const key = `chess:${d.chessPlayout}:${d.playoutPlies}:${d.quietExtension}`;
  const p = await cachedPlayout(step, key, () => chessPlayout(fen, first, sf, d));
  return materialVerdict(p, claim);
}

async function chessClaims(step: LessonStep, sf: StockfishEngine, d: SolveDepths): Promise<CheckResult> {
  const hasMaterial = step.claims.some((c) => c.kind === 'material');
  const by = sf.label(d.chess) + (hasMaterial ? `; material: ${sf.label(d.chessPlayout)}, розыгрыш ${d.playoutPlies} полуходов` : '');
  try {
    const parts: Part[] = [];
    for (const claim of step.claims) parts.push(await chessClaim(step, claim, sf, d));
    return combine('V4-claims', by, parts);
  } catch (e) {
    return failure('V4-claims', by, e);
  }
}

// ───────────────────────────── шашки ─────────────────────────────

const draughtsLabel = (depth: number): string => `draughts-search, ${depth} полуходов`;

function draughtsScoreText(score: number): string {
  const plies = pliesToResult(score);
  if (plies === null) return signed(score);
  return score > 0 ? `выигрыш за ${plies} полуход.` : `проигрыш за ${plies} полуход.`;
}

function scoreOfMove(r: SearchResult, m: DraughtsMove): number | null {
  const k = moveKey(m);
  return r.scores.find((s) => moveKey(s.move) === k)?.score ?? null;
}

function pvText(pos: Position, pv: readonly DraughtsMove[]): string {
  let p = pos;
  const out: string[] = [];
  for (const m of pv.slice(0, 8)) {
    out.push(moveText(p, m));
    p = applyMove(p, m);
  }
  return out.join(' ') + (pv.length > 8 ? ' …' : '');
}

/** Ничья по материалу между ходом ученика и другим ходом: перебор не доказывает, что ход лучший. */
function undecided(pos: Position, m: DraughtsMove, r: SearchResult, depth: number): Part | null {
  const best = normalizeScore(r.scores[0]?.score ?? 0);
  if (Math.abs(best) === WIN) return null;
  const k = moveKey(m);
  const rival = r.scores.find((s) => moveKey(s.move) !== k && normalizeScore(s.score) === best);
  if (!rival) return null;
  const note = `перебор на ${depth} полуходов не различает ход ${moveText(pos, m)} и ${moveText(pos, rival.move)} (оба ${draughtsScoreText(rival.score)})`;
  return { result: 'unverifiable', note };
}

/** Ход линии лучший? null — да; иначе причина. Сравнение по материалу, любой выигрыш равен любому. */
function draughtsPly(pos: Position, m: DraughtsMove, depth: number, student: boolean): Part | null {
  const r = searchRoot(pos, depth);
  const best = r.scores[0];
  const mine = scoreOfMove(r, m);
  if (!best || mine === null) return { result: 'fail', note: `ход ${moveText(pos, m)} не найден среди легальных` };
  if (r.truncated) {
    return { result: 'unverifiable', note: `перебор упёрся в предел взятий после ${moveText(pos, m)}: оценка ненадёжна` };
  }
  if (normalizeScore(mine) >= normalizeScore(best.score)) return student ? undecided(pos, m, r, depth) : null;
  const what = student ? 'ход' : 'ответ';
  const lead = `${what} ${moveText(pos, m)} (${draughtsScoreText(mine)}) не лучший`;
  const note = `${lead}: перебор предпочитает ${moveText(pos, best.move)} (${draughtsScoreText(best.score)}), линия ${pvText(pos, best.pv)}`;
  return { result: 'fail', note };
}

function draughtsLine(variant: Variant, fen: string, line: readonly string[], depth: number): Part | null {
  let pos = parseFen(variant, fen);
  for (const [i, text] of line.entries()) {
    const m = findMove(pos, text);
    if (!m) return { result: 'fail', note: `ход ${text} нелегален` };
    const problem = draughtsPly(pos, m, depth, i % 2 === 0);
    if (problem) return problem;
    pos = applyMove(pos, m);
  }
  return null;
}

function draughtsSolution(step: LessonStep, variant: Variant, d: SolveDepths): CheckResult {
  const by = `${draughtsLabel(d.draughts)} (контроль ${d.draughtsConfirm})`;
  try {
    const parts = step.expected.map((l): Part => {
      const deep = draughtsLine(variant, step.position.value, l.line, d.draughts);
      const shallow = draughtsLine(variant, step.position.value, l.line, d.draughtsConfirm);
      if (deep?.result !== shallow?.result) {
        const note = `на глубине ${d.draughts} и ${d.draughtsConfirm} разные выводы: ${deep?.note ?? shallow?.note ?? ''}`;
        return { result: 'unverifiable', note };
      }
      return deep ?? { result: 'pass', note: `линия ${l.line.join(' ')} — лучшие ходы обеих сторон` };
    });
    return combine('V3-solution', by, parts);
  } catch (e) {
    return failure('V3-solution', by, e);
  }
}

function draughtsMateClaim(pos: Position, first: DraughtsMove | null, moves: number, depth: number): Part {
  const r = searchRoot(pos, Math.max(depth, 2 * moves - 1));
  const score = first ? scoreOfMove(r, first) : (r.scores[0]?.score ?? null);
  const plies = score === null ? null : pliesToResult(score);
  const ok = score !== null && score > 0 && plies !== null && plies <= 2 * moves - 1;
  const claim = `утверждение «выигрыш партии за ${moves} ход.»`;
  if (ok) return { result: 'pass', note: `партия выиграна за ${plies} полуход. при лучшей защите` };
  return { result: 'fail', note: `${claim} неверно: перебор даёт ${score === null ? 'нет ходов' : draughtsScoreText(score)}` };
}

function draughtsOnlyMove(pos: Position, first: DraughtsMove | null, depth: number): Part {
  const r = searchRoot(pos, depth);
  const [best, second] = r.scores;
  const head = 'утверждение «единственный ход» неверно';
  if (!best) return { result: 'fail', note: `${head}: ходов нет` };
  if (first && normalizeScore(scoreOfMove(r, first) ?? -Infinity) < normalizeScore(best.score)) {
    return { result: 'fail', note: `${head}: перебор предпочитает ${moveText(pos, best.move)}` };
  }
  if (!second) return { result: 'pass', note: `${moveText(pos, best.move)} — единственный легальный ход` };
  const gap = normalizeScore(best.score) - normalizeScore(second.score);
  const pair = `${moveText(pos, best.move)} (${draughtsScoreText(best.score)}), второй ${moveText(pos, second.move)} (${draughtsScoreText(second.score)})`;
  return gap >= DRAUGHTS_ONLY_MOVE_MARGIN ? { result: 'pass', note: `единственный ход: ${pair}` } : { result: 'fail', note: `${head}: ${pair}` };
}

function pieceWord(king: boolean): string {
  return king ? 'дамка' : 'простая';
}

function draughtsCaptures(pos: Position, m: DraughtsMove): CaptureEvent[] {
  const by = pos.turn === 'white' ? 'w' : 'b';
  return m.captured.map((n) => {
    const king = pos.pieces.get(n)?.king === true;
    const square = pos.variant === 'russian' ? squareToAlg(pos.variant, n) : String(n);
    return { by, what: `${pieceWord(king)} ${square}` };
  });
}

function draughtsPromotion(pos: Position, m: DraughtsMove): CaptureEvent[] {
  if (!m.promotes) return [];
  const square = pos.variant === 'russian' ? squareToAlg(pos.variant, m.to) : String(m.to);
  return [{ by: pos.turn === 'white' ? 'w' : 'b', what: `дамка ${square}`, promotion: true }];
}

function draughtsPlayout(variant: Variant, fen: string, firstText: string | undefined, d: SolveDepths): Playout {
  let pos = parseFen(variant, fen);
  const startBalance = materialBalance(pos, 'white');
  const texts: string[] = [];
  const events: CaptureEvent[] = [];
  const play = (m: DraughtsMove): void => {
    texts.push(moveText(pos, m));
    events.push(...draughtsCaptures(pos, m), ...draughtsPromotion(pos, m));
    pos = applyMove(pos, m);
  };
  if (firstText) {
    const m = findMove(pos, firstText);
    if (!m) throw new Error(`ход ${firstText} нелегален`);
    play(m);
  }
  const forced = texts.length;
  let truncated = false;
  for (;;) {
    const best = bestMove(pos, d.draughtsPlayout);
    const done = texts.length - forced;
    if (!best || (done >= d.playoutPlies && best.move.captured.length === 0)) break;
    if (done >= d.playoutPlies + d.quietExtension) {
      truncated = true;
      break;
    }
    play(best.move);
  }
  const stuck = bestMove(pos, 1) === null;
  const winner = stuck ? (pos.turn === 'white' ? 'b' : 'w') : null;
  const by = `${draughtsLabel(d.draughtsPlayout)} за обе стороны, розыгрыш ${d.playoutPlies} полуходов`;
  return { startBalance, endBalance: materialBalance(pos, 'white'), winner, line: texts.join(' '), events, plies: texts.length, truncated, by };
}

function draughtsClaim(step: LessonStep, variant: Variant, claim: Claim, d: SolveDepths): Part | Promise<Part> {
  const pos = parseFen(variant, step.position.value);
  const firstText = step.expected[0]?.line[0];
  const first = firstText ? findMove(pos, firstText) : null;
  if (firstText && !first) return { result: 'fail', note: `ход ${firstText} нелегален` };
  if (claim.kind === 'mate') return draughtsMateClaim(pos, first, claim.moves, d.draughts);
  if (claim.kind === 'only-move') return draughtsOnlyMove(pos, first, d.draughts);
  const key = `${variant}:${d.draughtsPlayout}:${d.playoutPlies}:${d.quietExtension}`;
  const make = (): Promise<Playout> => Promise.resolve().then(() => draughtsPlayout(variant, step.position.value, firstText, d));
  return cachedPlayout(step, key, make).then((p) => materialVerdict(p, claim));
}

async function draughtsClaims(step: LessonStep, variant: Variant, d: SolveDepths): Promise<CheckResult> {
  const by = `${draughtsLabel(d.draughts)}; material: ${draughtsLabel(d.draughtsPlayout)}, розыгрыш ${d.playoutPlies} полуходов`;
  try {
    const parts: Part[] = [];
    for (const claim of step.claims) parts.push(await draughtsClaim(step, variant, claim, d));
    return combine('V4-claims', by, parts);
  } catch (e) {
    return failure('V4-claims', by, e);
  }
}

// ───────────────────────────── вход ─────────────────────────────

/** V3: ходы ученика — лучшие, ответы соперника — лучшая защита. */
export async function checkSolution(step: LessonStep, game: GameId, engines: Engines): Promise<CheckResult> {
  if (step.expected.length === 0) return { id: 'V3-solution', result: 'skip', note: 'шаг только показывает позицию' };
  const d = depthsOf(engines);
  if (game !== 'chess') return draughtsSolution(step, game, d);
  if (!engines.stockfish) return { id: 'V3-solution', result: 'unverifiable', note: NO_ENGINE_NOTE };
  return chessSolution(step, engines.stockfish, d);
}

/** V4: каждое утверждение из claims верно при лучшей защите. */
export async function checkClaims(step: LessonStep, game: GameId, engines: Engines): Promise<CheckResult> {
  if (step.claims.length === 0) return { id: 'V4-claims', result: 'skip', note: 'утверждений нет' };
  const d = depthsOf(engines);
  if (game !== 'chess') return draughtsClaims(step, game, d);
  if (!engines.stockfish) return { id: 'V4-claims', result: 'unverifiable', note: NO_ENGINE_NOTE };
  return chessClaims(step, engines.stockfish, d);
}
