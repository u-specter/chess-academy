// Проверка пакета задач Lichess движком Stockfish (веха M4, модуль K).
// Пакет НЕ меняется: скрипт пишет отчёт src/content/data/pack-report.json. `removed` — задачи из
// scripts/chess-pack-exclude.json (их сборщик пакета уже не берёт), `blocking` — новые задачи с
// замечаниями, которые надо исключить (код выхода 1), `keptBorderline` — оставленные пограничные.
//
// Запуск: npm run verify:chess-pack [-- --depth 20 --workers 7 --limit 50 | --only id,id --out /путь.json]
// Путь к движку: STOCKFISH (по умолчанию /opt/homebrew/bin/stockfish, затем `stockfish`).
//
// Критерий неоднозначности повторяет генератор lichess-puzzler
// (github.com/ornicar/lichess-puzzler, коммит 8e24b6d5e2b9618e41581a327926e4ac67c610a2):
//  - generator/util.py:44-54 `win_chances`: шансы −1…1, мат = ±1, иначе 2 / (1 + exp(−0.00368208 · cp)) − 1;
//  - generator/generator.py:55-61 `is_valid_attack`: ход ученика годится, если второго хода нет,
//    или это допустимый мат в 1, или win_chances(лучший) > win_chances(второй) + 0.7;
//  - generator/generator.py:36-52 `is_valid_mate_in_one`: мат в 1 допустим, если лучший НЕматующий
//    ход даёт win_chances ≤ 0.6.
// Отличия, заданные приложением: любой матующий ход ученик может сыграть на любом ходу (раннер его
// засчитывает), поэтому матующие альтернативы не считаются; ответы соперника не проверяются.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Chess } from 'chess.js';

const PACK = new URL('../src/puzzles/data/chess.json', import.meta.url);
const OUT = new URL('../src/content/data/pack-report.json', import.meta.url);
const EXCLUDE = new URL('./chess-pack-exclude.json', import.meta.url);
const DEFAULT_ENGINE = existsSync('/opt/homebrew/bin/stockfish') ? '/opt/homebrew/bin/stockfish' : 'stockfish';
const ENGINE_PATH = process.env.STOCKFISH ?? DEFAULT_ENGINE;

// Параметры детерминизма (src/content/CONTRACT.md): Threads 1, фиксированный Hash, фиксированная глубина,
// `ucinewgame` перед каждой позицией. Процессы-воркеры независимы, порядок отчёта — по пакету.
const HASH_MB = 64;
const LICHESS_MULTIPLIER = -0.00368208; // util.py:53
const ATTACK_MARGIN = 0.7; // generator.py:60
const MATE_IN_ONE_THRESHOLD = 0.6; // generator.py:39
const MIN_CELL = 3;
const BUCKET = 200;
const MIN_RATING = 600;

function parseArgs(argv) {
  const opts = { depth: 20, workers: 7, limit: Infinity, only: '', out: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i]?.replace(/^--/, '');
    if (key && key in opts && argv[i + 1] !== undefined) {
      opts[key] = typeof opts[key] === 'string' ? argv[i + 1] : Number(argv[i + 1]);
      i += 1;
    }
  }
  return opts;
}

/** win_chances из lichess-puzzler (util.py:44-54), с точки зрения стороны, чей ход. */
function winChances(score) {
  if (score.mate !== undefined) return score.mate > 0 ? 1 : -1;
  return 2 / (1 + Math.exp(LICHESS_MULTIPLIER * score.cp)) - 1;
}

// ─── Stockfish по UCI ─────────────────────────────────────────────────────────

/** Запускает движок; возвращает { send, next(predicate) → Promise<строки до совпадения>, close }. */
function openEngine() {
  const child = spawn(ENGINE_PATH, [], { stdio: ['pipe', 'pipe', 'inherit'] });
  const buffer = [];
  let waiter = null;
  createInterface({ input: child.stdout }).on('line', (line) => {
    buffer.push(line);
    if (waiter && waiter.until(line)) {
      const lines = buffer.splice(0);
      const { resolve } = waiter;
      waiter = null;
      resolve(lines);
    }
  });
  child.on('error', (err) => {
    process.stderr.write(`Не удалось запустить Stockfish (${ENGINE_PATH}): ${err.message}\n`);
    process.exit(1);
  });
  return {
    send: (cmd) => child.stdin.write(`${cmd}\n`),
    next: (until) => new Promise((resolve) => { waiter = { until, resolve }; }),
    close: () => { child.stdin.end('quit\n'); },
  };
}

async function initEngine(engine) {
  engine.send('uci');
  const lines = await engine.next((l) => l === 'uciok');
  engine.send('setoption name Threads value 1');
  engine.send(`setoption name Hash value ${HASH_MB}`);
  engine.send('isready');
  await engine.next((l) => l === 'readyok');
  return (lines.find((l) => l.startsWith('id name ')) ?? 'id name stockfish').slice(8);
}

/** Строка `info … multipv k score … pv …` → { k, depth, score, move } или null. */
function parseInfo(line) {
  if (!line.startsWith('info ') || !line.includes(' pv ') || /bound/.test(line)) return null;
  const depth = Number(/ depth (\d+)/.exec(line)?.[1]);
  const k = Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1);
  const cp = /score cp (-?\d+)/.exec(line);
  const mate = /score mate (-?\d+)/.exec(line);
  const move = / pv (\S+)/.exec(line)?.[1];
  if (!move || (!cp && !mate)) return null;
  return { k, depth, move, score: mate ? { mate: Number(mate[1]) } : { cp: Number(cp[1]) } };
}

/** Анализ позиции на фиксированной глубине; линии по рангу (самая глубокая запись каждой multipv). */
async function analyse(engine, { fen, moves, multipv, depth, searchmoves }) {
  engine.send('ucinewgame');
  engine.send(`setoption name MultiPV value ${multipv}`);
  engine.send('isready');
  await engine.next((l) => l === 'readyok');
  engine.send(`position fen ${fen}${moves.length ? ` moves ${moves.join(' ')}` : ''}`);
  engine.send(`go depth ${depth}${searchmoves ? ` searchmoves ${searchmoves}` : ''}`);
  const lines = await engine.next((l) => l.startsWith('bestmove'));
  const best = new Map();
  for (const info of lines.map(parseInfo)) {
    if (info && (best.get(info.k)?.depth ?? -1) <= info.depth) best.set(info.k, info);
  }
  return [...best.keys()].sort((a, b) => a - b).map((k) => best.get(k));
}

// ─── Запись ходов по-русски ───────────────────────────────────────────────────

const RU_PIECES = { K: 'Кр', Q: 'Ф', R: 'Л', B: 'С', N: 'К' };

function ruSan(san) {
  return san.replace(/^[KQRBN]/, (p) => RU_PIECES[p]).replace(/=([QRBN])/, (_, p) => `=${RU_PIECES[p]}`);
}

function ruScore(score) {
  if (score.mate !== undefined) return score.mate > 0 ? `мат в ${score.mate}` : `получает мат в ${-score.mate}`;
  const pawns = score.cp / 100;
  return `${pawns >= 0 ? '+' : '−'}${Math.abs(pawns).toFixed(1)}`;
}

function sanOf(game, uci) {
  const copy = new Chess(game.fen());
  return copy.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
}

// ─── Проверка одной задачи ────────────────────────────────────────────────────

/** Ходы, которые сразу ставят мат (раннер засчитывает любой из них). */
function matingMoves(game) {
  return game.moves({ verbose: true }).filter((m) => m.san.endsWith('#')).map((m) => m.lan);
}

/** Оценка хода решения: из multipv, а если его там нет — отдельным поиском `searchmoves`. */
async function solutionScore(engine, ctx, lines) {
  const found = lines.find((l) => l.move === ctx.solution);
  if (found) return found.score;
  const [only] = await analyse(engine, { ...ctx.search, multipv: 1, searchmoves: ctx.solution });
  return only?.score ?? null;
}

/** Вердикт по правилу lichess-puzzler для одного хода ученика: null или { category, note }. */
function verdict(ctx, solScore, alt) {
  const s = winChances(solScore);
  const a = winChances(alt.score);
  const n = ctx.studentMove;
  const solTxt = `${ruSan(ctx.solutionSan)} (${ruScore(solScore)})`;
  const altTxt = `${ruSan(alt.san)} (${ruScore(alt.score)})`;
  if (ctx.solutionMates) {
    if (a <= MATE_IN_ONE_THRESHOLD) return null;
    return { category: 'mateInOneAlternative', note: `ход ученика ${n} матует (${solTxt.split(' (')[0]}), но и нематующий ${altTxt} тоже решает: шансы ${a.toFixed(2)} > 0.6` };
  }
  if (s > a + ATTACK_MARGIN) return null;
  if (solScore.mate > 0 && alt.score.mate > 0) {
    return { category: 'alternativeMate', note: `у хода ученика ${n} есть другой путь к мату: ${solTxt} и ${altTxt}` };
  }
  if (a > s) {
    return { category: 'engineDisagrees', note: `ход ученика ${n}: движок предпочитает ${altTxt} ходу решения ${solTxt}` };
  }
  const margin = s - a;
  const close = margin < 0.1 ? 'равноценная альтернатива' : 'мал запас над альтернативой';
  return {
    category: 'smallMargin',
    margin,
    note: `у хода ученика ${n} ${close}: ${solTxt} против ${altTxt}, разница шансов ${margin.toFixed(2)} ≤ 0.7`,
  };
}

/** Проверяет один ход ученика (индекс ply в moves). */
async function checkStudentMove(engine, puzzle, ply, depth) {
  const game = new Chess(puzzle.fen);
  for (const uci of puzzle.moves.slice(0, ply)) game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const legal = game.moves().length;
  if (legal < 2) return null;
  const mates = matingMoves(game);
  const solution = puzzle.moves[ply];
  const search = { fen: puzzle.fen, moves: puzzle.moves.slice(0, ply), depth };
  const lines = await analyse(engine, { ...search, multipv: Math.min(legal, mates.length + 2) });
  const alt = lines.find((l) => l.move !== solution && !mates.includes(l.move));
  if (!alt) return null;
  const ctx = {
    search, solution, studentMove: (ply + 1) / 2, solutionMates: mates.includes(solution), solutionSan: sanOf(game, solution),
  };
  const solScore = await solutionScore(engine, ctx, lines);
  if (!solScore) return { category: 'engineDisagrees', note: `ход ученика ${ctx.studentMove}: движок не оценил ход решения` };
  return verdict(ctx, solScore, { ...alt, san: sanOf(game, alt.move) });
}

async function checkPuzzle(engine, puzzle, depth) {
  const flags = [];
  for (let ply = 1; ply < puzzle.moves.length; ply += 2) {
    const flag = await checkStudentMove(engine, puzzle, ply, depth);
    if (flag) flags.push(flag);
  }
  return flags;
}

// ─── Прогон по пакету ─────────────────────────────────────────────────────────

/** Воркеры берут задачи из общей очереди; результаты кладутся по индексу пакета. */
async function runAll(puzzles, opts) {
  const results = new Array(puzzles.length);
  let next = 0;
  let done = 0;
  let engineName = 'stockfish';
  const worker = async () => {
    const engine = openEngine();
    engineName = await initEngine(engine);
    while (next < puzzles.length) {
      const i = next;
      next += 1;
      results[i] = await checkPuzzle(engine, puzzles[i], opts.depth);
      done += 1;
      if (done % 100 === 0) process.stderr.write(`  проверено ${done}/${puzzles.length}\n`);
    }
    engine.close();
  };
  await Promise.all(Array.from({ length: Math.max(1, opts.workers) }, worker));
  return { results, engineName };
}

// ─── Что сломается, если убрать кандидатов ────────────────────────────────────

function cellKey(p) {
  return `${p.motif}|${MIN_RATING + BUCKET * Math.floor((p.rating - MIN_RATING) / BUCKET)}`;
}

/** Клетки, где останется 1–2 задачи, и задачи, у которых пропадёт «сестра» в пределах ±200. */
function invariantRisk(puzzles, flaggedIds) {
  const kept = puzzles.filter((p) => !flaggedIds.has(p.id));
  const cells = new Map();
  for (const p of puzzles) {
    const c = cells.get(cellKey(p)) ?? { before: 0, after: 0 };
    cells.set(cellKey(p), { before: c.before + 1, after: c.after + (flaggedIds.has(p.id) ? 0 : 1) });
  }
  const cellsBelowMin = [...cells]
    .filter(([, c]) => c.after > 0 && c.after < MIN_CELL && c.after < c.before)
    .map(([cell, c]) => ({ cell, before: c.before, after: c.after }));
  const cellsEmptied = [...cells].filter(([, c]) => c.after === 0 && c.before > 0).map(([cell, c]) => ({ cell, before: c.before }));
  const hasSister = (p, pool) => pool.some((q) => q.id !== p.id && q.motif === p.motif && Math.abs(q.rating - p.rating) <= BUCKET);
  const lostSister = kept.filter((p) => hasSister(p, puzzles) && !hasSister(p, kept)).map((p) => p.id);
  return { cellsBelowMin, cellsEmptied, lostSister };
}

/** Описательная раскладка запасов у `smallMargin` (без новых порогов: решение — за владельцем). */
function marginHistogram(results) {
  const ranges = [[0, 0.1], [0.1, 0.3], [0.3, 0.5], [0.5, 0.7]];
  const margins = results.flat().filter((f) => f.category === 'smallMargin').map((f) => f.margin);
  return Object.fromEntries(
    ranges.map(([lo, hi]) => [`${lo.toFixed(1)}–${hi.toFixed(1)}`, margins.filter((m) => m >= lo && (m < hi || hi === 0.7)).length]),
  );
}

/**
 * Решение владельца (M4, модуль K): удаляются задачи с замечаниями `mateInOneAlternative`,
 * `alternativeMate`, `engineDisagrees` и `smallMargin` с разницей шансов < 0.5.
 * `smallMargin` 0.5–0.7 остаётся: Lichess принял эти задачи на глубине 50, а у порога 0.7
 * оценки глубины 20 «плавают».
 */
const BORDERLINE_MIN = 0.5;

function isBlocking(flag) {
  return flag.category !== 'smallMargin' || flag.margin < BORDERLINE_MIN;
}

/** Замечания по задачам: блокирующие (надо исключить) и пограничные (оставлены). */
function classify(puzzles, results) {
  const blocking = [];
  const borderline = [];
  const byCategory = {};
  puzzles.forEach((p, i) => {
    const flags = results[i] ?? [];
    if (flags.length === 0) return;
    for (const f of flags) byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
    const item = { id: p.id, note: flags.map((f) => f.note).join('; '), categories: [...new Set(flags.map((f) => f.category))] };
    (flags.some(isBlocking) ? blocking : borderline).push(item);
  });
  return { blocking, borderline, byCategory };
}

function readExcluded() {
  return JSON.parse(readFileSync(EXCLUDE, 'utf8')).map((e) => ({ id: e.id, note: e.reason }));
}

function buildReport(puzzles, results, engineName, opts) {
  const { blocking, borderline, byCategory } = classify(puzzles, results);
  const flagged = [...blocking, ...borderline];
  return {
    checkedAt: new Date().toISOString(),
    engine: `${engineName.toLowerCase()}, depth ${opts.depth}, threads 1, hash ${HASH_MB}`,
    total: puzzles.length,
    passed: puzzles.length - flagged.length,
    removed: readExcluded(),
    dryRun: false,
    rule:
      'lichess-puzzler generator.py:55-61 (is_valid_attack, запас 0.7 по win_chances), :36-52 (мат в 1, порог 0.6), ' +
      'util.py:44-54 (win_chances); матующие альтернативы не считаются. Удаляются mateInOneAlternative, alternativeMate, ' +
      'engineDisagrees и smallMargin < 0.5; smallMargin 0.5–0.7 оставлен (решение владельца)',
    blocking,
    keptBorderline: {
      count: borderline.length,
      note: 'Оставлены: запас хода решения над альтернативой 0.5–0.7 по win_chances на глубине 20. Lichess принял эти задачи на глубине 50, у порога 0.7 оценки «плавают», а альтернатива в них заметно слабее.',
      items: borderline,
    },
    puzzlesByCategory: Object.fromEntries(
      Object.keys(byCategory).sort().map((c) => [c, flagged.filter((r) => r.categories.includes(c)).length]),
    ),
    movesByCategory: Object.fromEntries(Object.keys(byCategory).sort().map((c) => [c, byCategory[c]])),
    smallMarginHistogram: marginHistogram(results),
    ifRemoved: { note: 'что сломается, если убрать и пограничные задачи', ...invariantRisk(puzzles, new Set(borderline.map((r) => r.id))) },
  };
}

function selectPuzzles(all, opts) {
  if (opts.only) {
    const ids = new Set(opts.only.split(','));
    return all.filter((p) => ids.has(p.id));
  }
  return Number.isFinite(opts.limit) ? all.slice(0, opts.limit) : all;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const puzzles = selectPuzzles(JSON.parse(readFileSync(PACK, 'utf8')), opts);
  const started = Date.now();
  const { results, engineName } = await runAll(puzzles, opts);
  const report = buildReport(puzzles, results, engineName, opts);
  writeFileSync(opts.out ? new URL(`file://${opts.out}`) : OUT, `${JSON.stringify(report, null, 2)}\n`);
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  process.stdout.write(
    `Проверено ${report.total} задач за ${seconds} с (${report.engine}, воркеров ${opts.workers}).\n` +
      `Исключено списком: ${report.removed.length}; блокирующих замечаний: ${report.blocking.length} ` +
      `${report.blocking.map((b) => b.id).join(', ')}; пограничных оставлено: ${report.keptBorderline.count}\n` +
      `По категориям (задач): ${JSON.stringify(report.puzzlesByCategory)}\n`,
  );
  if (report.blocking.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  process.stderr.write(`Проверка пакета не удалась: ${err.stack ?? err.message}\n`);
  process.exit(1);
});
