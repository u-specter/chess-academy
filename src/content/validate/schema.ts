/**
 * V1 — схема контента (CONTRACT «Правила проверки», PLAN §3, §4.3).
 * Формы: *Issues(x: unknown) → список причин по-русски «путь: что не так»; пустой список — форма верна.
 * Перекрёстные проверки: id уникальны, тема и requires существуют, шаги 1…N, имя файла = id,
 * provenanceId = prov.<id>, формат позиции соответствует игре.
 */
import type { GameId } from '../../puzzles/types';
import type { CheckResult, Lesson, Provenance, Source, Topic } from '../types';
/** Список причин по-русски; пустой — проблем нет. */
export type Issues = readonly string[];
type Obj = Readonly<Record<string, unknown>>;
type Check = (x: unknown, path: string) => Issues;

function isObj(x: unknown): x is Obj {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

const show = (v: unknown): string => (v === undefined ? 'ничего' : JSON.stringify(v));

function str(o: Obj, key: string, p: string): Issues {
  const v = o[key];
  return typeof v === 'string' && v.trim() !== '' ? [] : [`${p}.${key}: нужна непустая строка, а не ${show(v)}`];
}

function nullableStr(o: Obj, key: string, p: string): Issues {
  const v = o[key];
  return v === null || typeof v === 'string' ? [] : [`${p}.${key}: нужна строка или null, а не ${show(v)}`];
}

function oneOf(o: Obj, key: string, values: readonly string[], p: string): Issues {
  const v = o[key];
  return typeof v === 'string' && values.includes(v) ? [] : [`${p}.${key}: допустимо ${values.join(' | ')}, а не ${show(v)}`];
}

function posInt(o: Obj, key: string, p: string): Issues {
  const v = o[key];
  return Number.isInteger(v) && (v as number) > 0 ? [] : [`${p}.${key}: нужно целое число больше 0, а не ${show(v)}`];
}

function positiveNumber(o: Obj, key: string, p: string): Issues {
  const v = o[key];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? [] : [`${p}.${key}: нужно число больше 0, а не ${show(v)}`];
}

function arrayOf(o: Obj, key: string, p: string, item: Check): Issues {
  const v = o[key];
  if (!Array.isArray(v)) return [`${p}.${key}: нужен массив, а не ${show(v)}`];
  return v.flatMap((x, i) => item(x, `${p}.${key}[${i}]`));
}

const nonEmptyString: Check = (x, q) => (typeof x === 'string' && x.trim() !== '' ? [] : [`${q}: нужна непустая строка`]);

function strArray(o: Obj, key: string, p: string): Issues {
  return arrayOf(o, key, p, nonEmptyString);
}

function need(o: Obj, key: string, p: string, check: Check): Issues {
  return check(o[key], `${p}.${key}`);
}

/** Необязательное поле: отсутствует (или undefined) — нормально, иначе проверяется. */
function optional(o: Obj, key: string, p: string, check: Check): Issues {
  return o[key] === undefined ? [] : check(o[key], `${p}.${key}`);
}

const GAMES: readonly GameId[] = ['chess', 'russian', 'international'];
const STATUSES = ['draft', 'approved'] as const;

function positionIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { format, value }`];
  return [...oneOf(x, 'format', ['fen', 'pdn-fen'], p), ...str(x, 'value', p)];
}

function marksIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект «поле → go | hit»`];
  return Object.entries(x).flatMap(([sq, v]) =>
    v === 'go' || v === 'hit' ? [] : [`${p}.${sq}: пометка должна быть go или hit, а не ${JSON.stringify(v)}`],
  );
}

function expectedIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { line, acceptAnyMate? }`];
  const line = Array.isArray(x.line) && x.line.length === 0 ? [`${p}.line: линия пуста — нужен хотя бы ход ученика`] : [];
  const any = optional(x, 'acceptAnyMate', p, (v, q) => (typeof v === 'boolean' ? [] : [`${q}: нужно true или false`]));
  return [...strArray(x, 'line', p), ...line, ...any];
}

function mistakeIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { move, reply?, text }`];
  const reply = optional(x, 'reply', p, nonEmptyString);
  const text = typeof x.text === 'string' ? [] : [`${p}.text: нужна строка`];
  return [...str(x, 'move', p), ...reply, ...text];
}

function claimIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект утверждения`];
  if (x.kind === 'mate') return posInt(x, 'moves', p);
  if (x.kind === 'only-move') return [];
  if (x.kind === 'material') return [...oneOf(x, 'side', ['w', 'b'], p), ...positiveNumber(x, 'atLeast', p)];
  return [`${p}.kind: утверждение должно быть mate, only-move или material, а не ${JSON.stringify(x.kind)}`];
}

function stepIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: шаг должен быть объектом`];
  return [
    ...posInt(x, 'n', p),
    ...oneOf(x, 'mode', ['example', 'guided', 'solo'], p),
    ...str(x, 'title', p),
    ...str(x, 'text', p),
    ...need(x, 'position', p, positionIssues),
    ...optional(x, 'marks', p, marksIssues),
    ...arrayOf(x, 'expected', p, expectedIssues),
    ...arrayOf(x, 'mistakes', p, mistakeIssues),
    ...arrayOf(x, 'claims', p, claimIssues),
  ];
}

function sourceRefIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { sourceId, locator }`];
  return [...str(x, 'sourceId', p), ...str(x, 'locator', p)];
}

/** Форма урока. Пустой список — x можно считать Lesson. */
export function lessonIssues(x: unknown): Issues {
  if (!isObj(x)) return ['урок: файл должен содержать объект'];
  const p = typeof x.id === 'string' ? x.id : 'урок';
  const noSteps = Array.isArray(x.steps) && x.steps.length === 0 ? [`${p}.steps: в уроке нет шагов`] : [];
  return [
    ...str(x, 'id', p),
    ...str(x, 'topic', p),
    ...oneOf(x, 'game', GAMES, p),
    ...str(x, 'title', p),
    ...arrayOf(x, 'steps', p, stepIssues),
    ...noSteps,
    ...arrayOf(x, 'sources', p, sourceRefIssues),
    ...str(x, 'provenanceId', p),
    ...oneOf(x, 'status', STATUSES, p),
  ];
}

export function isLesson(x: unknown): x is Lesson {
  return lessonIssues(x).length === 0;
}

function practiceIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { source, motifs, size }`];
  const max = optional(x, 'ratingMax', p, (v, q) => (typeof v === 'number' && v > 0 ? [] : [`${q}: нужно число больше 0`]));
  return [...oneOf(x, 'source', ['lichess', 'generated'], p), ...strArray(x, 'motifs', p), ...max, ...posInt(x, 'size', p)];
}

/** Форма темы. */
export function topicIssues(x: unknown): Issues {
  if (!isObj(x)) return ['тема: нужен объект'];
  const p = typeof x.id === 'string' ? `тема ${x.id}` : 'тема';
  const circle = optional(x, 'circle', p, (v, q) => (Number.isInteger(v) && (v as number) > 0 ? [] : [`${q}: нужно целое больше 0`]));
  return [
    ...str(x, 'id', p),
    ...oneOf(x, 'game', GAMES, p),
    ...str(x, 'stage', p),
    ...str(x, 'title', p),
    ...str(x, 'goal', p),
    ...str(x, 'level', p),
    ...circle,
    ...optional(x, 'requires', p, (v, q) => (Array.isArray(v) ? v.flatMap((r, i) => nonEmptyString(r, `${q}[${i}]`)) : [`${q}: нужен массив`])),
    ...strArray(x, 'lessonIds', p),
    ...optional(x, 'practice', p, practiceIssues),
    ...oneOf(x, 'status', STATUSES, p),
  ];
}

function licenseIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { light, basis }`];
  return [...oneOf(x, 'light', ['green', 'yellow', 'red'], p), ...str(x, 'basis', p)];
}

/** Форма карточки источника (PLAN §3.6). */
export function sourceIssues(x: unknown): Issues {
  if (!isObj(x)) return ['источник: нужен объект'];
  const p = typeof x.id === 'string' ? `источник ${x.id}` : 'источник';
  return [
    ...str(x, 'id', p),
    ...str(x, 'title', p),
    ...str(x, 'author', p),
    ...oneOf(x, 'game', [...GAMES, 'all'], p),
    ...oneOf(x, 'type', ['book', 'site', 'database', 'rules', 'design', 'generated'], p),
    ...optional(x, 'url', p, nonEmptyString),
    ...oneOf(x, 'processing', ['queued', 'reading', 'done'], p),
    ...oneOf(x, 'evidence', ['read', 'known'], p),
    ...need(x, 'license', p, licenseIssues),
    ...strArray(x, 'taken', p),
  ];
}

function provPositionIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { step, from }`];
  return [...posInt(x, 'step', p), ...str(x, 'from', p)];
}

function quoteIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { text, sourceId, locator }`];
  const locator = typeof x.locator === 'string' ? [] : [`${p}.locator: нужна строка`];
  return [...str(x, 'text', p), ...str(x, 'sourceId', p), ...locator];
}

function editIssues(x: unknown, p: string): Issues {
  if (!isObj(x)) return [`${p}: нужен объект { at, what }`];
  return [...str(x, 'at', p), ...str(x, 'what', p)];
}

function provenanceShape(x: Record<string, unknown>, p: string): Issues {
  return [
    ...str(x, 'id', p),
    ...str(x, 'lessonId', p),
    ...oneOf(x, 'createdBy', ['claude', 'owner'], p),
    ...strArray(x, 'sources', p),
    ...arrayOf(x, 'positions', p, provPositionIssues),
    ...arrayOf(x, 'quotes', p, quoteIssues),
    ...nullableStr(x, 'reviewedBy', p),
    ...nullableStr(x, 'reviewedAt', p),
    ...arrayOf(x, 'edits', p, editIssues),
  ];
}

/** Форма журнала происхождения + id = prov.<lessonId> + имя файла = id.json. */
export function provenanceIssues(x: unknown, fileName?: string): Issues {
  if (!isObj(x)) return ['журнал: файл должен содержать объект'];
  const p = typeof x.id === 'string' ? `журнал ${x.id}` : 'журнал';
  const shape = provenanceShape(x, p);
  if (shape.length > 0) return shape;
  const want = `prov.${String(x.lessonId)}`;
  const id = x.id === want ? [] : [`${p}.id: должен быть ${want}`];
  const file = fileName === undefined || fileName === `${String(x.id)}.json` ? [] : [`${p}: имя файла ${fileName} не совпадает с id`];
  return [...id, ...file];
}

export function isProvenance(x: unknown): x is Provenance {
  return isObj(x) && provenanceShape(x, 'журнал').length === 0;
}

export function isTopic(x: unknown): x is Topic {
  return topicIssues(x).length === 0;
}

export function isSource(x: unknown): x is Source {
  return sourceIssues(x).length === 0;
}

/** Повторы в списке id. */
export function duplicates(ids: readonly string[]): readonly string[] {
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

/** Проблемы одной темы, видимые из каталога: requires на несуществующие темы. */
export function topicLinkIssues(topic: Topic, topics: readonly Topic[]): Issues {
  const known = new Set(topics.map((t) => t.id));
  return (topic.requires ?? [])
    .filter((r) => !known.has(r))
    .map((r) => `тема ${topic.id}: requires ссылается на несуществующую тему ${r}`);
}

/** Каталог целиком: повторы id тем и источников, requires. */
export function catalogIssues(topics: readonly Topic[], sources: readonly Source[]): Issues {
  return [
    ...duplicates(topics.map((t) => t.id)).map((id) => `тема ${id}: id повторяется`),
    ...duplicates(sources.map((s) => s.id)).map((id) => `источник ${id}: id повторяется`),
    ...topics.flatMap((t) => topicLinkIssues(t, topics)),
  ];
}

export interface SchemaContext {
  readonly topics: readonly Topic[];
  /** id всех уроков (для проверки уникальности). */
  readonly lessonIds: readonly string[];
  /** Имя файла урока: 'chess.T06.L1.json'. Не задано — не проверяется. */
  readonly fileName?: string;
}

function topicIssuesFor(lesson: Lesson, topics: readonly Topic[]): Issues {
  const topic = topics.find((t) => t.id === lesson.topic);
  if (!topic) return [`тема ${lesson.topic} не найдена в topics.json`];
  const game = topic.game === lesson.game ? [] : [`игра урока ${lesson.game} не совпадает с игрой темы ${topic.game}`];
  return [...game, ...topicLinkIssues(topic, topics)];
}

/** Перекрёстные проблемы урока целиком (общие для всех шагов). */
export function lessonLinkIssues(lesson: Lesson, ctx: SchemaContext): Issues {
  const dup = ctx.lessonIds.filter((id) => id === lesson.id).length > 1 ? [`id урока ${lesson.id} повторяется`] : [];
  const file =
    ctx.fileName === undefined || ctx.fileName === `${lesson.id}.json`
      ? []
      : [`имя файла ${ctx.fileName} не совпадает с id ${lesson.id}`];
  const prov = lesson.provenanceId === `prov.${lesson.id}` ? [] : [`provenanceId должен быть prov.${lesson.id}`];
  return [...dup, ...topicIssuesFor(lesson, ctx.topics), ...file, ...prov];
}

function stepLinkIssues(lesson: Lesson, index: number): Issues {
  const step = lesson.steps[index];
  if (!step) return [`шага с индексом ${index} нет`];
  const n = step.n === index + 1 ? [] : [`шаг под номером n = ${step.n} стоит ${index + 1}-м: шаги нумеруются 1…N`];
  const want = lesson.game === 'chess' ? 'fen' : 'pdn-fen';
  const format = step.position.format === want ? [] : [`формат позиции должен быть ${want} для игры ${lesson.game}`];
  return [...n, ...format];
}

/** V1 для шага урока: общие проблемы урока + проблемы самого шага. */
export function checkSchema(lesson: Lesson, index: number, ctx: SchemaContext): CheckResult {
  const issues = [...lessonLinkIssues(lesson, ctx), ...stepLinkIssues(lesson, index)];
  return issues.length === 0
    ? { id: 'V1-schema', result: 'pass' }
    : { id: 'V1-schema', result: 'fail', note: issues.join('; ') };
}
