/**
 * Валидатор контента V1–V5 (веха M4, src/content/CONTRACT.md): читает src/content/data,
 * проверяет каждый шаг каждого урока, пишет src/content/data/report.json и печатает сводку.
 *
 * V1 схема, V2 легальность, V5 лицензия — модуль P (src/content/validate/{schema,legal,license}).
 * V3 решение и V4 утверждения — модуль E (src/content/validate/solve.ts), Stockfish — если есть.
 * V3/V4 запускаются только для шагов, прошедших V2: движок не получает незаконных позиций.
 *
 * Запуск:
 *   npm run validate:content                       — все уроки, report.json заново
 *   npm run validate:content -- --only <lessonId>  — один урок, слияние с прежним report.json
 *   npm run validate:content -- --data <dir>       — другой каталог данных (например, фикстуры тестов)
 *   npm run validate:content -- --dry              — не писать report.json, только сводка
 *   npm run validate:content -- --allow-no-engine  — без Stockfish: прежние вердикты движка сохраняются
 * Без Stockfish (и без --allow-no-engine) report.json с шахматными уроками не пишется.
 * Код выхода 1: approved урок не прошёл или не проверен Stockfish; файл урока не читается как урок; ошибки каталога.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GameId } from '../src/puzzles/types';
import type { CheckResult, ContentReport, Lesson, LessonStep, Provenance, ReportItem, Source, Topic, ValidationStatus } from '../src/content/types';
import { lessonHash } from '../src/content/validate/hash';
import { catalogIssues, isProvenance, isSource, isTopic, lessonIssues, provenanceIssues, sourceIssues, topicIssues, checkSchema } from '../src/content/validate/schema';
import { CHESS_BY, checkLegal } from '../src/content/validate/legal';
import { checkLicense } from '../src/content/validate/license';
import {
  NO_ENGINE_BY,
  buildItem,
  buildReport,
  failedApproved,
  isContentReport,
  lessonEntry,
  mergeReport,
  preserveEngineVerdicts,
  type LessonSummary,
  type ValidatorReport,
} from '../src/content/validate/report';
import type { Engines } from '../src/content/validate/solve';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DATA = join(ROOT, 'src/content/data');
const DRAUGHTS_TOOL = 'ядро шашек src/draughts';

const USAGE = `Валидатор контента V1–V5.
  npm run validate:content [-- --only <lessonId>] [--data <каталог>] [--dry] [--allow-no-engine] [--help]
  --only <id>        проверить один урок и слить результат с прежним report.json
  --data <dir>       каталог данных (по умолчанию src/content/data)
  --dry              не писать report.json
  --allow-no-engine  писать report.json без Stockfish; прежние вердикты движка (pass/fail) для
                     неизменённых шагов сохраняются, остальные шахматные V3/V4 — «Stockfish не найден»
Без Stockfish и без --allow-no-engine report.json с шахматными уроками не пишется.
Код выхода 1: approved урок не прошёл или не проверен Stockfish, файл урока не читается, ошибки каталога.`;

interface Args {
  readonly only: string | null;
  readonly data: string;
  readonly dry: boolean;
  readonly allowNoEngine: boolean;
  readonly help: boolean;
}

function argValue(argv: readonly string[], flag: string): string | null {
  const i = argv.indexOf(flag);
  if (i < 0) return null;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`после ${flag} нужно значение`);
  return v;
}

function parseArgs(argv: readonly string[]): Args {
  const known = new Set(['--only', '--data', '--dry', '--allow-no-engine', '--help', '-h']);
  const unknown = argv.filter((a, i) => a.startsWith('-') && !known.has(a) && !['--only', '--data'].includes(argv[i - 1] ?? ''));
  if (unknown.length > 0) throw new Error(`неизвестный флаг: ${unknown.join(', ')}`);
  const data = argValue(argv, '--data');
  return {
    only: argValue(argv, '--only'),
    data: data === null ? DEFAULT_DATA : resolve(data),
    dry: argv.includes('--dry'),
    allowNoEngine: argv.includes('--allow-no-engine'),
    help: argv.includes('--help') || argv.includes('-h'),
  };
}

// ——— чтение данных ———

interface JsonFile {
  readonly file: string;
  readonly data: unknown;
}

interface RawData {
  readonly sources: unknown;
  readonly topics: unknown;
  readonly lessons: readonly JsonFile[];
  readonly provenance: readonly JsonFile[];
  readonly issues: readonly string[];
}

type Read = { readonly ok: true; readonly data: unknown } | { readonly ok: false; readonly why: string };

function readJson(path: string): Read {
  try {
    return { ok: true, data: JSON.parse(readFileSync(path, 'utf8')) as unknown };
  } catch (e) {
    return { ok: false, why: `${path}: не читается как JSON (${e instanceof Error ? e.message : String(e)})` };
  }
}

function readDir(dir: string): { files: readonly JsonFile[]; issues: readonly string[] } {
  if (!existsSync(dir)) return { files: [], issues: [] };
  const reads = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((file) => ({ file, r: readJson(join(dir, file)) }));
  return {
    files: reads.flatMap(({ file, r }) => (r.ok ? [{ file, data: r.data }] : [])),
    issues: reads.flatMap(({ r }) => (r.ok ? [] : [r.why])),
  };
}

function readList(path: string): { data: unknown; issues: readonly string[] } {
  if (!existsSync(path)) return { data: [], issues: [] };
  const r = readJson(path);
  return r.ok ? { data: r.data, issues: [] } : { data: [], issues: [r.why] };
}

function loadData(dir: string): RawData {
  const sources = readList(join(dir, 'sources.json'));
  const topics = readList(join(dir, 'topics.json'));
  const lessons = readDir(join(dir, 'lessons'));
  const provenance = readDir(join(dir, 'provenance'));
  return {
    sources: sources.data,
    topics: topics.data,
    lessons: lessons.files,
    provenance: provenance.files,
    issues: [...sources.issues, ...topics.issues, ...lessons.issues, ...provenance.issues],
  };
}

// ——— каталог ———

interface Catalog {
  readonly sources: readonly Source[];
  readonly topics: readonly Topic[];
  readonly provenance: ReadonlyMap<string, Provenance>;
  readonly lessons: readonly { readonly file: string; readonly lesson: Lesson }[];
  /** Файлы уроков, которые не читаются как Lesson: id из имени файла и причины. */
  readonly broken: readonly { readonly id: string; readonly issues: readonly string[] }[];
  readonly issues: readonly string[];
}

function listOf(x: unknown, name: string): { items: readonly unknown[]; issues: readonly string[] } {
  return Array.isArray(x) ? { items: x, issues: [] } : { items: [], issues: [`${name}: нужен массив`] };
}

function buildCatalog(raw: RawData): Catalog {
  const src = listOf(raw.sources, 'sources.json');
  const top = listOf(raw.topics, 'topics.json');
  const sources = src.items.filter(isSource);
  const topics = top.items.filter(isTopic);
  const provIssues = raw.provenance.flatMap((f) => provenanceIssues(f.data, f.file).map((s) => `provenance/${f.file}: ${s}`));
  const provenance = new Map(raw.provenance.map((f) => f.data).filter(isProvenance).map((p) => [p.id, p] as const));
  const checked = raw.lessons.map((f) => ({ file: f.file, data: f.data, issues: lessonIssues(f.data) }));
  return {
    sources,
    topics,
    provenance,
    lessons: checked.flatMap((c) => (c.issues.length === 0 ? [{ file: c.file, lesson: c.data as Lesson }] : [])),
    broken: checked.filter((c) => c.issues.length > 0).map((c) => ({ id: c.file.replace(/\.json$/, ''), issues: c.issues })),
    issues: [
      ...raw.issues,
      ...src.issues,
      ...top.issues,
      ...src.items.flatMap((s) => sourceIssues(s).map((m) => `sources.json: ${m}`)),
      ...top.items.flatMap((t) => topicIssues(t).map((m) => `topics.json: ${m}`)),
      ...catalogIssues(topics, sources),
      ...provIssues,
    ],
  };
}

// ——— движки (модуль E) ———

interface EngineApi {
  readonly checkSolution: (step: LessonStep, game: GameId, engines: Engines) => Promise<CheckResult>;
  readonly checkClaims: (step: LessonStep, game: GameId, engines: Engines) => Promise<CheckResult>;
  readonly engines: Engines;
  readonly name: string | null;
  readonly close: () => Promise<void>;
}

async function openEngines(): Promise<EngineApi> {
  try {
    const solve = await import('../src/content/validate/solve');
    const sf = await import('../src/content/validate/stockfish');
    const stockfish = sf.hasStockfish() ? await sf.openStockfish() : null;
    return {
      checkSolution: solve.checkSolution,
      checkClaims: solve.checkClaims,
      engines: { stockfish },
      name: stockfish?.name ?? null,
      close: async () => stockfish?.close(),
    };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new Error(`Не загрузился модуль движков (src/content/validate/solve.ts, stockfish.ts — модуль E): ${why}`);
  }
}

// ——— проверка урока ———

const skip = (id: CheckResult['id'], note: string): CheckResult => ({ id, result: 'skip', note });

async function guarded(id: CheckResult['id'], run: () => Promise<CheckResult>): Promise<CheckResult> {
  try {
    return await run();
  } catch (e) {
    return { id, result: 'fail', note: `проверка упала: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function checkStep(lesson: Lesson, file: string, index: number, cat: Catalog, api: EngineApi): Promise<ReportItem> {
  const step = lesson.steps[index]!;
  const ctx = { topics: cat.topics, lessonIds: [...cat.lessons.map((l) => l.lesson.id), ...cat.broken.map((b) => b.id)], fileName: file };
  const v1 = checkSchema(lesson, index, ctx);
  const v2 = checkLegal(step, lesson.game);
  const legal = v2.result === 'pass';
  const v3 = legal ? await guarded('V3-solution', () => api.checkSolution(step, lesson.game, api.engines)) : skip('V3-solution', 'не проверялось: шаг не прошёл V2');
  const v4 = legal ? await guarded('V4-claims', () => api.checkClaims(step, lesson.game, api.engines)) : skip('V4-claims', 'не проверялось: шаг не прошёл V2');
  return buildItem(lesson, step, [v1, v2, markNoEngine(v3, lesson.game, api), markNoEngine(v4, lesson.game, api)]);
}

/** Шахматная V3/V4 без Stockfish помечается NO_ENGINE_BY: такой «unverifiable» не прячет провал. */
function markNoEngine(c: CheckResult, game: GameId, api: EngineApi): CheckResult {
  const missing = game === 'chess' && api.engines.stockfish === null && c.result === 'unverifiable';
  return missing ? { ...c, by: NO_ENGINE_BY } : c;
}

interface LessonResult {
  readonly items: readonly ReportItem[];
  readonly entry: LessonSummary;
}

async function checkLesson(lesson: Lesson, file: string, cat: Catalog, api: EngineApi): Promise<LessonResult> {
  const items: ReportItem[] = [];
  for (const index of lesson.steps.keys()) items.push(await checkStep(lesson, file, index, cat, api));
  const v5 = checkLicense(lesson, cat.sources, cat.provenance.get(lesson.provenanceId));
  return { items, entry: lessonEntry(lesson.id, items, v5, lessonHash(lesson, cat)) };
}

function brokenEntry(b: Catalog['broken'][number]): LessonResult['entry'] {
  return { id: b.id, status: 'failed', v5: skip('V5-license', `файл урока не прошёл V1: ${b.issues.join('; ')}`), hash: '' };
}

// ——— отчёт и сводка ———

function toolsOf(items: readonly ReportItem[], api: EngineApi): readonly string[] {
  const by = items.flatMap((i) => i.checks.map((c) => c.by)).filter((b): b is string => b !== undefined);
  return [CHESS_BY, DRAUGHTS_TOOL, `node ${process.version}`, ...(api.name ? [api.name] : [NO_ENGINE_BY]), ...by];
}

/** Прежний отчёт: для --only обязан читаться; для полного прогона нечитаемый просто не используется. */
function readPrevious(path: string, strict: boolean): ValidatorReport | null {
  if (!existsSync(path)) return null;
  const r = readJson(path);
  if (r.ok && isContentReport(r.data)) return r.data;
  if (strict) throw new Error(`${path}: прежний отчёт не читается — запустите без --only`);
  return null;
}

function requireEngine(args: Args, api: EngineApi, lessons: readonly Lesson[]): void {
  const needs = lessons.some((l) => l.game === 'chess');
  if (!needs || api.engines.stockfish !== null || args.dry || args.allowNoEngine) return;
  throw new Error(
    'Stockfish не найден (STOCKFISH или stockfish в PATH): шахматные V3/V4 не проверить, report.json не записан. ' +
      'Установите Stockfish или запустите с --allow-no-engine (прежние вердикты движка сохранятся).',
  );
}

const STATUS_RU: Readonly<Record<ValidationStatus, string>> = {
  passed: 'прошёл',
  failed: 'НЕ ПРОШЁЛ',
  unverifiable: 'не проверено',
  pending: 'ждёт',
};

function count(items: readonly ReportItem[], s: ValidationStatus): number {
  return items.filter((i) => i.status === s).length;
}

function printSummary(report: ContentReport): void {
  console.log('\nУрок                          Итог          Шаги: да / ?  / нет   V5');
  for (const l of report.lessons) {
    const own = report.items.filter((i) => i.lessonId === l.id);
    const steps = `${count(own, 'passed')} / ${count(own, 'unverifiable')} / ${count(own, 'failed')}`;
    console.log(`${l.id.padEnd(30)}${STATUS_RU[l.status].padEnd(14)}${steps.padEnd(20)}${l.v5.result}`);
  }
  const notes = report.items.flatMap((i) =>
    i.checks.filter((c) => c.result === 'fail' || c.result === 'unverifiable').map((c) => `  ${i.ref} ${c.id} ${c.result}: ${c.note ?? ''}`),
  );
  const v5 = report.lessons.filter((l) => l.v5.result === 'fail' || l.v5.result === 'skip').map((l) => `  ${l.id} V5: ${l.v5.note ?? ''}`);
  if (notes.length + v5.length > 0) console.log(['\nЗамечания:', ...notes, ...v5].join('\n'));
  console.log(`\nВсего: уроков ${report.lessons.length}, шагов ${report.items.length}, не прошло ${count(report.items, 'failed')}, не проверено ${count(report.items, 'unverifiable')}.`);
}

function printProblems(title: string, lines: readonly string[]): void {
  if (lines.length > 0) console.error([`\n${title}:`, ...lines.map((l) => `  ${l}`)].join('\n'));
}

// ——— главный ход ———

async function validate(args: Args, cat: Catalog): Promise<ValidatorReport> {
  const targets = cat.lessons.filter((l) => args.only === null || l.lesson.id === args.only);
  const brokenTargets = cat.broken.filter((b) => args.only === null || b.id === args.only);
  if (args.only !== null && targets.length + brokenTargets.length === 0) throw new Error(`урока ${args.only} нет в ${args.data}/lessons`);
  const api = await openEngines();
  try {
    requireEngine(args, api, targets.map((t) => t.lesson));
    const results: LessonResult[] = [];
    for (const t of targets) results.push(await checkLesson(t.lesson, t.file, cat, api));
    const items = results.flatMap((r) => r.items);
    const lessons = [...results.map((r) => r.entry), ...brokenTargets.map(brokenEntry)];
    return buildReport({ checkedAt: new Date().toISOString(), tools: toolsOf(items, api), items, lessons });
  } finally {
    await api.close();
  }
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return 0;
  }
  const cat = buildCatalog(loadData(args.data));
  const reportPath = join(args.data, 'report.json');
  const fresh = await validate(args, cat);
  const existing = [...cat.lessons.map((l) => l.lesson.id), ...cat.broken.map((b) => b.id)];
  const previous = readPrevious(reportPath, args.only !== null);
  const merged = args.only === null ? fresh : mergeReport(previous, fresh, [args.only], existing);
  const report = preserveEngineVerdicts(merged, previous);
  if (!args.dry) writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  printSummary(report);
  const failed = failedApproved(cat.lessons.map((l) => l.lesson), report);
  printProblems('Ошибки каталога (sources, topics, provenance)', cat.issues);
  printProblems('Файлы уроков не читаются как урок', cat.broken.map((b) => `${b.id}: ${b.issues.join('; ')}`));
  printProblems('Approved уроки не прошли проверку (или их не проверял Stockfish)', failed);
  console.log(args.dry ? '\nreport.json не записан (--dry).' : `\nОтчёт: ${reportPath}`);
  return failed.length + cat.broken.length + cat.issues.length > 0 ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(`Ошибка: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  },
);
