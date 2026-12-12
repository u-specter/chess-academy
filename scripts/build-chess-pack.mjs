// Сборка офлайн-пакета шахматных задач из базы Lichess (CC0).
// Запуск: npm run build:chess-pack -- /путь/к/lichess_db_puzzle.csv.zst
// Дамп читается потоком через `zstd -dc`, распакованный файл на диск не пишется.
// Результат: src/puzzles/data/chess.json (массив ChessPuzzle, см. src/puzzles/types.ts).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { gzipSync } from 'node:zlib';
import { Chess } from 'chess.js';

const OUT = new URL('../src/puzzles/data/chess.json', import.meta.url);
/**
 * Задачи, исключённые после проверки движком (scripts/verify-chess-pack.mjs): `{ id, reason }`.
 * Исключение действует как отбраковка chess.js: квоты считаются по полному списку кандидатов,
 * а на место исключённой задачи встаёт следующая по хешу из той же клетки. Остальные id не меняются.
 */
const EXCLUDE = new URL('./chess-pack-exclude.json', import.meta.url);
const ZSTD = process.env.ZSTD ?? 'zstd';
// Начало заголовка; в новых выгрузках после OpeningTags есть ещё столбцы (DailyDate)
const EXPECTED_HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl';

// Фильтры (research/PLAN.md §4.1)
const MIN_POPULARITY = 85;
const MIN_PLAYS = 1000;
const MAX_RD = 90;
const MIN_RATING = 600;
const MAX_RATING = 2200; // не включая: последняя корзина 2000–2199
const MAX_MOVES = 8; // ход соперника + не больше 4 ходов ученика

// Стратификация: мотив × корзина рейтинга по 200
const BUCKET = 200;
const MIN_CELL = 3; // у реванша должны быть «сёстры» в пределах ±200
const MIN_BUCKETS_PER_MOTIF = 3; // мотив, которого хватает меньше чем на 3 корзины, не берём
const TARGET_TOTAL = 1500;
/** Вес корзин: новичок стартует около 1200 (1500 − 300), низкие рейтинги гуще. */
const BUCKET_WEIGHTS = [1.0, 1.3, 1.5, 1.5, 1.2, 0.9, 0.7, 0.5];
/** Основные мотивы получают в CORE_WEIGHT раз больше задач в клетке. */
const CORE_WEIGHT = 3;
const CORE_MOTIFS = new Set(['mateIn1', 'backRankMate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'mateIn2']);

/**
 * Приоритет тактических тегов: мотив задачи — первый найденный тег.
 * Сначала матовые картины, потом мат в 1, особые ходы, узкие тактические приёмы,
 * широкие приёмы, мат в 2–4 и в конце — общие теги (жертва, пешка, атака на короля).
 * Мета-теги (длина, фаза, оценка, уровень партии, `mate`) мотивом не бывают.
 * Малоизвестные картины (мат Пильсбери, «оперный», «слепые свиньи» и т. п.) и `collinearMove`
 * в список не входят: такие задачи получают следующий тег по списку (часто `mateIn1`/`mateIn2`).
 */
const MOTIF_PRIORITY = [
  'smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'epauletteMate',
  'hookMate', 'dovetailMate', 'doubleBishopMate',
  'mateIn1',
  'enPassant', 'underPromotion', 'castling',
  'doubleCheck', 'discoveredCheck', 'discoveredAttack', 'interference', 'clearance', 'xRayAttack',
  'skewer', 'deflection', 'attraction', 'capturingDefender', 'intermezzo',
  'fork', 'pin', 'trappedPiece', 'promotion', 'zugzwang', 'quietMove', 'defensiveMove',
  'attackingF2F7', 'hangingPiece',
  'mateIn2', 'mateIn3', 'mateIn4',
  'sacrifice', 'advancedPawn', 'exposedKing', 'kingsideAttack', 'queensideAttack',
];

/**
 * Теги, которые засчитываются мотивом, только если они описывают ПЕРВЫЙ ход ученика (moves[1]).
 * Иначе подсказка первого уровня («ищите рокировку», «ищите двойной шах») уведёт ученика
 * в сторону от верного первого хода. Не подошёл — берётся следующий тег по списку.
 */
const FIRST_MOVE_CONDITIONS = {
  enPassant: (m) => m.isEnPassant(),
  underPromotion: (m) => m.isPromotion() && m.promotion !== 'q',
  castling: (m) => m.isKingsideCastle() || m.isQueensideCastle(),
  quietMove: (m, after) => !m.isCapture() && !m.isEnPassant() && !after.inCheck(),
  doubleCheck: (_m, after) => checkers(after).length >= 2,
  discoveredCheck: (m, after) => checkers(after).some((sq) => !movedSquares(m).includes(sq)),
};

/** Поля фигур, которые дают шах королю стороны, чей ход. */
function checkers(game) {
  const color = game.turn();
  const [king] = game.findPiece({ type: 'k', color });
  return king ? game.attackers(king, color === 'w' ? 'b' : 'w') : [];
}

/** Куда встали фигуры, сделавшие ход (при рокировке — король и ладья). */
function movedSquares(m) {
  const rank = m.to[1];
  if (m.isKingsideCastle()) return [m.to, `f${rank}`];
  if (m.isQueensideCastle()) return [m.to, `d${rank}`];
  return [m.to];
}

function toMove(uci) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] };
}

/** Первый ход ученика (Move из chess.js) и позиция после него; null, если линия не играется. */
function studentFirstMove(fen, moves) {
  try {
    const after = new Chess(fen);
    after.move(toMove(moves[0]));
    return { move: after.move(toMove(moves[1])), after };
  } catch {
    return null;
  }
}

/** Теги задачи из списка приоритета, по порядку; условные проверяются по первому ходу ученика. */
function motifChain(row) {
  const tags = MOTIF_PRIORITY.filter((m) => row.themes.includes(m));
  if (!tags.some((m) => m in FIRST_MOVE_CONDITIONS)) return tags;
  const first = studentFirstMove(row.fen, row.moves);
  return tags.filter((m) => !(m in FIRST_MOVE_CONDITIONS) || (first !== null && FIRST_MOVE_CONDITIONS[m](first.move, first.after)));
}

/** Тег означает мат на последнем ходу: `mate`, `mateInN`, `…Mate`. */
function isMateTag(tag) {
  return tag === 'mate' || /^mateIn\d$/.test(tag) || /Mate$/.test(tag);
}

/** Детерминированный порядок внутри клетки: хеш id, при равенстве — сам id. */
function hashKey(id) {
  return createHash('sha1').update(id).digest('hex').slice(0, 12) + id;
}

function bucketOf(rating) {
  return Math.floor((rating - MIN_RATING) / BUCKET);
}

/** Разбор строки CSV. Полей в кавычках в дампе нет; OpeningTags в конце не нужен. */
function parseRow(line) {
  const f = line.split(',');
  if (f.length < 9) return null;
  return {
    id: f[0],
    fen: f[1],
    moves: f[2].split(' '),
    rating: Number(f[3]),
    rd: Number(f[4]),
    popularity: Number(f[5]),
    plays: Number(f[6]),
    themes: f[7].split(' ').filter(Boolean),
    url: f[8],
  };
}

/** Фильтры по порядку; возвращает имя не пройденного фильтра или null. */
function failedFilter(row) {
  if (row.popularity < MIN_POPULARITY) return 'popularity';
  if (row.plays < MIN_PLAYS) return 'plays';
  if (row.rd > MAX_RD) return 'ratingDeviation';
  if (row.rating < MIN_RATING || row.rating >= MAX_RATING) return 'rating';
  if (row.moves.length > MAX_MOVES || row.moves.length < 2) return 'length';
  return null;
}

/**
 * Ограниченные «резервуары» по клеткам «первый мотив из списка × корзина»: в каждой
 * держим RESERVOIR кандидатов с наименьшим хешем id. Этого хватает с запасом
 * (в клетку берём десятки задач), а память не растёт до миллиона строк.
 */
const RESERVOIR = 300;

function addToReservoir(reservoirs, key, row) {
  const list = reservoirs.get(key) ?? [];
  list.push(row); // локальный накопитель
  if (list.length >= RESERVOIR * 2) {
    list.sort((x, y) => (x.sortKey < y.sortKey ? -1 : 1));
    list.length = RESERVOIR;
  }
  reservoirs.set(key, list);
}

/** Обрабатывает одну строку CSV: фильтры, счётчики, резервуар. */
function consumeLine(line, counts, reservoirs) {
  counts.total += 1;
  const row = parseRow(line);
  if (!row) { counts.malformed += 1; return; }
  const failed = failedFilter(row);
  if (failed) { counts[failed] += 1; return; }
  counts.passed += 1;
  const chain = motifChain(row);
  for (const tag of Object.keys(FIRST_MOVE_CONDITIONS)) {
    if (row.themes.includes(tag) && !chain.includes(tag)) counts.notFirstMove[tag] = (counts.notFirstMove[tag] ?? 0) + 1;
  }
  if (chain.length === 0) { counts.noMotif += 1; return; }
  addToReservoir(reservoirs, `${chain[0]}|${bucketOf(row.rating)}`, { ...row, chain, sortKey: hashKey(row.id) });
}

/** Читает дамп потоком через zstd; возвращает кандидатов из резервуаров и счётчики. */
async function readCandidates(zstPath) {
  const child = spawn(ZSTD, ['-dc', zstPath], { stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`zstd завершился с кодом ${code}`))));
  });
  child.stderr.on('data', (d) => process.stderr.write(d));
  const counts = {
    total: 0, popularity: 0, plays: 0, ratingDeviation: 0, rating: 0, length: 0, malformed: 0, passed: 0, noMotif: 0,
    notFirstMove: {},
  };
  const reservoirs = new Map();
  let header = null;
  for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    if (header === null) {
      header = line;
      if (!header.startsWith(EXPECTED_HEADER)) throw new Error(`Неожиданный заголовок CSV: ${header}`);
    } else if (line) {
      consumeLine(line, counts, reservoirs);
    }
  }
  await exited;
  if (counts.total === 0) throw new Error('Дамп пуст');
  return { candidates: [...reservoirs.values()].flat(), counts };
}

/** Главный мотив: первый разрешённый тег из уже проверенной цепочки `chain`. */
function motifOf(chain, allowed) {
  return chain.find((m) => allowed.has(m)) ?? null;
}

/** Таблица «мотив → массив длиной в число корзин» с числом кандидатов. */
function availability(candidates, allowed) {
  const table = new Map();
  for (const c of candidates) {
    const motif = motifOf(c.chain, allowed);
    if (!motif) continue;
    const row = table.get(motif) ?? new Array(BUCKET_WEIGHTS.length).fill(0);
    row[bucketOf(c.rating)] += 1;
    table.set(motif, row);
  }
  return table;
}

/** Убирает мотивы, которых хватает меньше чем на MIN_BUCKETS_PER_MOTIF корзин; повтор до устойчивости. */
function chooseMotifs(candidates) {
  let allowed = new Set(MOTIF_PRIORITY);
  for (;;) {
    const table = availability(candidates, allowed);
    const next = new Set(
      MOTIF_PRIORITY.filter((m) => (table.get(m) ?? []).filter((n) => n >= MIN_CELL).length >= MIN_BUCKETS_PER_MOTIF),
    );
    if (next.size === allowed.size) return { allowed, table };
    allowed = next;
  }
}

/** Кандидаты по клеткам `motif|bucket`, отсортированные по хешу id. */
function groupCells(candidates, allowed) {
  const cells = new Map();
  for (const c of candidates) {
    const motif = motifOf(c.chain, allowed);
    if (!motif) continue;
    const key = `${motif}|${bucketOf(c.rating)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ ...c, motif }); // локальный накопитель
  }
  return new Map([...cells].map(([k, list]) => [k, [...list].sort((a, b) => (a.sortKey < b.sortKey ? -1 : 1))]));
}

/** Квоты по мотивам в одной корзине: минимум MIN_CELL, остальное по весам («водоналив»). */
function cellQuotas(motifs, avail, quota) {
  const eligible = motifs.filter((m) => avail(m) >= MIN_CELL);
  const counts = new Map(eligible.map((m) => [m, MIN_CELL]));
  let left = quota - MIN_CELL * eligible.length;
  const weight = (m) => (CORE_MOTIFS.has(m) ? CORE_WEIGHT : 1);
  while (left > 0) {
    const open = eligible.filter((m) => counts.get(m) < avail(m));
    if (open.length === 0) break;
    const pick = open.reduce((best, m) => (counts.get(m) / weight(m) < counts.get(best) / weight(best) ? m : best));
    counts.set(pick, counts.get(pick) + 1);
    left -= 1;
  }
  return counts;
}

/** Проигрывает линию в chess.js: все ходы легальны; при матовом теге — финальная позиция мат. */
function validateLine(fen, moves, themes) {
  let game;
  try {
    game = new Chess(fen);
  } catch {
    return 'fen';
  }
  for (const uci of moves) {
    try {
      game.move(toMove(uci));
    } catch {
      return 'illegal';
    }
  }
  if (themes.some(isMateTag) && !game.isCheckmate()) return 'notMate';
  return null;
}

/** Берёт из клетки `want` задач, прошедших проверку; отбракованные считает. */
function takeValid(list, want, rejects, excluded) {
  const taken = [];
  for (const c of list) {
    if (taken.length === want) break;
    const reason = excluded.has(`lichess:${c.id}`) ? 'excluded' : validateLine(c.fen, c.moves, c.themes);
    if (reason) { rejects[reason] = (rejects[reason] ?? 0) + 1; continue; }
    taken.push(c);
  }
  return taken;
}

function toPuzzle(c) {
  return {
    id: `lichess:${c.id}`,
    game: 'chess',
    fen: c.fen,
    moves: c.moves,
    rating: c.rating,
    motif: c.motif,
    themes: c.themes,
    source: { kind: 'lichess', url: c.url },
  };
}

/** Стратифицированный отбор с проверкой; клетки, где осталось меньше MIN_CELL, выбрасываются. */
function select(candidates, excluded) {
  const { allowed } = chooseMotifs(candidates);
  const cells = groupCells(candidates, allowed);
  const motifs = MOTIF_PRIORITY.filter((m) => allowed.has(m));
  const weightSum = BUCKET_WEIGHTS.reduce((a, b) => a + b, 0);
  const rejects = {};
  const droppedCells = [];
  const picked = [];
  BUCKET_WEIGHTS.forEach((w, b) => {
    const avail = (m) => cells.get(`${m}|${b}`)?.length ?? 0;
    const quotas = cellQuotas(motifs, avail, Math.round((TARGET_TOTAL * w) / weightSum));
    for (const [m, want] of quotas) {
      const taken = takeValid(cells.get(`${m}|${b}`) ?? [], want, rejects, excluded);
      if (taken.length < MIN_CELL) droppedCells.push(`${m}|${b}`);
      else picked.push(...taken);
    }
  });
  return { picked, rejects, droppedCells };
}

/** Печатает счётчики фильтров, отбраковку, размер файла и таблицу «мотив × корзина». */
function report(counts, candidates, result, json) {
  const motifs = [...new Set(result.picked.map((p) => p.motif))];
  const ordered = MOTIF_PRIORITY.filter((m) => motifs.includes(m));
  const lines = [
    `Всего строк: ${counts.total}; отсеяно — популярность: ${counts.popularity}, решений: ${counts.plays}, ` +
      `RD: ${counts.ratingDeviation}, рейтинг: ${counts.rating}, длина: ${counts.length}, битых: ${counts.malformed}`,
    `Прошли фильтры: ${counts.passed}; без тактического тега: ${counts.noMotif}; в резервуарах: ${candidates.length}`,
    `Условные теги не засчитаны (не первый ход ученика): ${JSON.stringify(counts.notFirstMove)}`,
    `Отбраковано (chess.js и список исключений): ${JSON.stringify(result.rejects)}; выброшено клеток: ${result.droppedCells.join(', ') || 'нет'}`,
    `Задач в пакете: ${result.picked.length}; размер ${json.length} Б, gzip ${gzipSync(json, { level: 9 }).length} Б`,
    `Мотивы (${ordered.length}): ${ordered.join(', ')}`,
    'Клетки (мотив: корзины 600…2000):',
    ...ordered.map((m) => {
      const row = BUCKET_WEIGHTS.map((_, b) => result.picked.filter((p) => p.motif === m && bucketOf(p.rating) === b).length);
      return `  ${m.padEnd(18)} ${row.map((n) => String(n).padStart(4)).join('')}  = ${row.reduce((a, n) => a + n, 0)}`;
    }),
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

/** Список исключений: массив `{ id: 'lichess:…', reason: '…' }`; битый файл — ошибка сборки. */
function readExcluded() {
  const list = JSON.parse(readFileSync(EXCLUDE, 'utf8'));
  const valid = Array.isArray(list) && list.every((e) => /^lichess:[A-Za-z0-9]+$/.test(e?.id) && typeof e.reason === 'string' && e.reason);
  if (!valid) throw new Error('chess-pack-exclude.json: нужен массив { id: "lichess:…", reason: "…" }');
  return new Set(list.map((e) => e.id));
}

async function main() {
  const zstPath = process.argv[2];
  if (!zstPath) throw new Error('Укажите путь к lichess_db_puzzle.csv.zst');
  const excluded = readExcluded();
  const { candidates, counts } = await readCandidates(zstPath);
  const result = select(candidates, excluded);
  const puzzles = [...result.picked]
    .sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(toPuzzle);
  const json = JSON.stringify(puzzles);
  writeFileSync(OUT, json + '\n');
  report(counts, candidates, result, json);
}

main().catch((err) => {
  process.stderr.write(`Сборка пакета не удалась: ${err.message}\n`);
  process.exit(1);
});
