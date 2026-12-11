// @vitest-environment node
/**
 * Конвейер контента (модуль P вехи M4): V1 схема, V2 легальность, V5 лицензия, хеш шага, отчёт.
 * Позиции — из макетов: шахматы `Puzzle.dc.html` (Лd8#), русские шашки — задача из 07 §5.2.
 */
import { describe, expect, it } from 'vitest';
import { fenFromAlgebraic } from '../../../src/draughts/ui/setup';
import type { CheckResult, ContentReport, Lesson, LessonStep, Provenance, Source, Topic } from '../../../src/content/types';
import {
  catalogIssues,
  checkSchema,
  isLesson,
  lessonIssues,
  provenanceIssues,
  sourceIssues,
  topicIssues,
} from '../../../src/content/validate/schema';
import { checkLegal } from '../../../src/content/validate/legal';
import { checkLicense, countSentences } from '../../../src/content/validate/license';
import { canonicalJson, stepHash } from '../../../src/content/validate/hash';
import {
  buildItem,
  buildReport,
  freshnessIssues,
  lessonEntry,
  mergeReport,
  stepStatus,
} from '../../../src/content/validate/report';
import { fixture } from './fixtures/load';

const CHESS_FEN = '6k1/5ppp/8/8/8/8/1q3PPP/3R2K1 w - - 0 1';
const RUSSIAN_FEN = fenFromAlgebraic('russian', 'W', ['a1', 'b2', 'c3', 'g1'], ['a5', 'e5', 'h6']);

const topics = fixture('topics.json') as readonly Topic[];
const sources = fixture('sources.json') as readonly Source[];
const chessLesson = fixture('lessons/chess.T06.L1.json') as Lesson;
const russianLesson = fixture('lessons/russian.RO3.L1.json') as Lesson;
const chessProv = fixture('provenance/prov.chess.T06.L1.json') as Provenance;
const russianProv = fixture('provenance/prov.russian.RO3.L1.json') as Provenance;
const allIds = [chessLesson.id, russianLesson.id];
const ctx = { topics, lessonIds: allIds, fileName: 'chess.T06.L1.json' };

function step(lesson: Lesson, i = 0): LessonStep {
  const s = lesson.steps[i];
  if (!s) throw new Error(`нет шага ${i}`);
  return s;
}

function withStep(lesson: Lesson, patch: Partial<LessonStep>, i = 0): Lesson {
  return { ...lesson, steps: lesson.steps.map((s, k) => (k === i ? { ...s, ...patch } : s)) };
}

const pass = (id: CheckResult['id']): CheckResult => ({ id, result: 'pass' });

describe('фикстуры совпадают с макетами', () => {
  it('позиции фикстур — те самые позиции макетов', () => {
    expect(step(chessLesson).position.value).toBe(CHESS_FEN);
    expect(step(russianLesson).position.value).toBe(RUSSIAN_FEN);
  });
});

describe('V1 схема: формы данных', () => {
  it('корректные урок, темы, источники и журнал проходят', () => {
    expect(lessonIssues(chessLesson)).toEqual([]);
    expect(lessonIssues(russianLesson)).toEqual([]);
    expect(topics.flatMap((t) => topicIssues(t))).toEqual([]);
    expect(sources.flatMap((s) => sourceIssues(s))).toEqual([]);
    expect(provenanceIssues(chessProv, 'prov.chess.T06.L1.json')).toEqual([]);
    expect(isLesson(chessLesson)).toBe(true);
  });

  it('не объект и пустой объект — не урок, с причинами по-русски', () => {
    expect(isLesson(null)).toBe(false);
    expect(lessonIssues('урок').join()).toMatch(/объект/);
    const issues = lessonIssues({});
    expect(issues.some((s) => s.includes('id'))).toBe(true);
    expect(issues.some((s) => s.includes('steps'))).toBe(true);
  });

  it('называет поле и причину: неверный mode шага', () => {
    const bad = withStep(chessLesson, { mode: 'lecture' as LessonStep['mode'] });
    const issues = lessonIssues(bad);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/steps\[0\]\.mode/);
    expect(issues[0]).toMatch(/example|guided|solo/);
  });

  it('утверждения: mate требует целое moves > 0, material — сторону и число', () => {
    const bad = withStep(chessLesson, {
      claims: [{ kind: 'mate', moves: 0 }, { kind: 'material', side: 'x', atLeast: 'много' } as never],
    });
    const issues = lessonIssues(bad).join('\n');
    expect(issues).toMatch(/claims\[0\]\.moves/);
    expect(issues).toMatch(/claims\[1\]\.side/);
    expect(issues).toMatch(/claims\[1\]\.atLeast/);
  });

  it('пустой урок без шагов и пустая линия expected не проходят', () => {
    expect(lessonIssues({ ...chessLesson, steps: [] }).join()).toMatch(/steps/);
    expect(lessonIssues(withStep(chessLesson, { expected: [{ line: [] }] })).join()).toMatch(/line/);
  });

  it('пометки: только go и hit', () => {
    const bad = withStep(chessLesson, { marks: { d1: 'boom' as never } });
    expect(lessonIssues(bad).join()).toMatch(/marks\.d1/);
  });

  it('журнал: id = prov.<lessonId> и имя файла = id', () => {
    expect(provenanceIssues({ ...chessProv, id: 'prov.other' }, 'prov.other.json').join()).toMatch(/prov\.chess\.T06\.L1/);
    expect(provenanceIssues(chessProv, 'wrong.json').join()).toMatch(/имя файла/);
  });
});

describe('V1 схема: перекрёстные проверки по шагам', () => {
  it('корректный урок: pass на каждом шаге', () => {
    expect(checkSchema(chessLesson, 0, ctx)).toEqual({ id: 'V1-schema', result: 'pass' });
    expect(checkSchema(chessLesson, 1, ctx).result).toBe('pass');
  });

  it('тема не найдена', () => {
    const r = checkSchema({ ...chessLesson, topic: 'chess.T99' }, 0, ctx);
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/chess\.T99/);
  });

  it('id урока повторяется', () => {
    const r = checkSchema(chessLesson, 0, { ...ctx, lessonIds: [...allIds, chessLesson.id] });
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/повтор/);
  });

  it('имя файла не совпадает с id', () => {
    const r = checkSchema(chessLesson, 0, { ...ctx, fileName: 'chess.T06.L2.json' });
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/имя файла/);
  });

  it('provenanceId должен быть prov.<id>', () => {
    const r = checkSchema({ ...chessLesson, provenanceId: 'prov.x' }, 0, ctx);
    expect(r.note).toMatch(/provenanceId/);
  });

  it('шаги пронумерованы 1…N: ошибка — только у сбившегося шага', () => {
    const bad = withStep(chessLesson, { n: 5 }, 1);
    expect(checkSchema(bad, 0, ctx).result).toBe('pass');
    const r = checkSchema(bad, 1, ctx);
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/n = 5.*2|2.*n = 5/);
  });

  it('формат позиции соответствует игре', () => {
    const bad = withStep(chessLesson, { position: { format: 'pdn-fen', value: CHESS_FEN } });
    expect(checkSchema(bad, 0, ctx).note).toMatch(/fen/);
  });

  it('игра урока совпадает с игрой темы', () => {
    const r = checkSchema({ ...russianLesson, topic: 'chess.T06' }, 0, { ...ctx, fileName: undefined });
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/игра/);
  });

  it('каталог: requires на несуществующую тему и повтор id', () => {
    const broken = [...topics, { ...topics[0]!, requires: ['chess.R05'] }];
    const issues = catalogIssues(broken, sources).join('\n');
    expect(issues).toMatch(/chess\.R05/);
    expect(issues).toMatch(/повтор/);
    expect(catalogIssues(topics, sources)).toEqual([]);
  });

  it('ошибка requires темы попадает в V1 её уроков', () => {
    const broken = topics.map((t) => (t.id === 'chess.T06' ? { ...t, requires: ['chess.R05'] } : t));
    expect(checkSchema(chessLesson, 0, { ...ctx, topics: broken }).note).toMatch(/chess\.R05/);
  });
});

describe('V2 легальность: шахматы', () => {
  it('Лd8# из макета: позиция, линия, ошибка и пометки легальны', () => {
    const r = checkLegal(step(chessLesson), 'chess');
    expect(r).toMatchObject({ id: 'V2-legal', result: 'pass' });
    expect(r.by).toMatch(/^chess\.js@\d/);
  });

  it('незаконный FEN', () => {
    const r = checkLegal({ ...step(chessLesson), position: { format: 'fen', value: '8/8/8/8/8/8/8/8 w - - 0 1' } }, 'chess');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/позиция/i);
  });

  it('нелегальный ход в линии назван с номером', () => {
    const r = checkLegal({ ...step(chessLesson), expected: [{ line: ['d1d8', 'g8h8'] }] }, 'chess');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/g8h8/);
  });

  it('ход не в UCI отклоняется', () => {
    expect(checkLegal({ ...step(chessLesson), expected: [{ line: ['Rd8#'] }] }, 'chess').note).toMatch(/UCI/);
  });

  it('превращение: только с буквой фигуры', () => {
    const base = { ...step(chessLesson), position: { format: 'fen' as const, value: '8/P7/8/8/8/8/8/k6K w - - 0 1' }, marks: undefined, mistakes: [] };
    expect(checkLegal({ ...base, expected: [{ line: ['a7a8q'] }] }, 'chess').result).toBe('pass');
    expect(checkLegal({ ...base, expected: [{ line: ['a7a8'] }] }, 'chess').result).toBe('fail');
  });

  it('ошибка и её опровержение проверяются в позиции шага', () => {
    const bad = { ...step(chessLesson), mistakes: [{ move: 'd1d2', reply: 'b2c4', text: '' }] };
    const r = checkLegal(bad, 'chess');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/b2c4/);
  });

  it('пометка на несуществующем поле', () => {
    const r = checkLegal({ ...step(chessLesson), marks: { i9: 'go' } }, 'chess');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/i9/);
  });
});

describe('V2 легальность: шашки', () => {
  it('задача из макета: c3-b4, a5:c3, b2:d4:f6 легальны', () => {
    const r = checkLegal(step(russianLesson), 'russian');
    expect(r).toMatchObject({ id: 'V2-legal', result: 'pass' });
  });

  it('обязательный бой: тихий ход вместо взятия нелегален', () => {
    const r = checkLegal({ ...step(russianLesson), expected: [{ line: ['c3-b4', 'e5-f4'] }] }, 'russian');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/e5-f4/);
  });

  it('незаконный FEN ядра', () => {
    const r = checkLegal({ ...step(russianLesson), position: { format: 'pdn-fen', value: 'X:W1:B2' } }, 'russian');
    expect(r.result).toBe('fail');
  });

  it('простая на поле превращения — позиция невозможна', () => {
    const r = checkLegal({ ...step(russianLesson), position: { format: 'pdn-fen', value: 'W:W1,29:B13' }, expected: [], mistakes: [], marks: undefined }, 'russian');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/превращ/);
  });

  it('пометки: любое поле доски N×N, светлые тоже; за доской — нет', () => {
    const base = step(russianLesson);
    expect(checkLegal({ ...base, marks: { a2: 'go', h8: 'hit' } }, 'russian').result).toBe('pass');
    expect(checkLegal({ ...base, marks: { i1: 'go' } }, 'russian').result).toBe('fail');
    expect(checkLegal({ ...base, marks: { j10: 'go' } }, 'international').result).not.toBe('pass');
  });

  it('международные: пометка j10 существует на доске 10×10', () => {
    const intl = { ...base10(), marks: { j10: 'go' as const } };
    expect(checkLegal(intl, 'international').result).toBe('pass');
  });
});

function base10(): LessonStep {
  return {
    ...step(russianLesson),
    position: { format: 'pdn-fen', value: 'W:W46:B5' },
    expected: [],
    mistakes: [],
    marks: undefined,
  };
}

describe('V5 лицензия и происхождение', () => {
  it('зелёный источник и полный журнал — pass', () => {
    expect(checkLicense(chessLesson, sources, chessProv)).toMatchObject({ id: 'V5-license', result: 'pass' });
    expect(checkLicense(russianLesson, sources, russianProv).result).toBe('pass');
  });

  it('нет карточки источника', () => {
    const r = checkLicense({ ...chessLesson, sources: [{ sourceId: 'src.none', locator: 'x' }] }, sources, chessProv);
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/src\.none/);
  });

  it('красный источник запрещён', () => {
    const lesson = { ...chessLesson, sources: [...chessLesson.sources, { sourceId: 'src.red-site', locator: '/' }] };
    expect(checkLicense(lesson, sources, chessProv).note).toMatch(/красн/);
  });

  it('позиция из жёлтого источника запрещена', () => {
    const prov = { ...chessProv, positions: [{ step: 1, from: 'src.yellow-book, с. 41' }, { step: 2, from: 'lichess:00Mbv' }] };
    const lesson = { ...chessLesson, sources: [...chessLesson.sources, { sourceId: 'src.yellow-book', locator: 'гл. 3' }] };
    const r = checkLicense(lesson, sources, prov);
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/жёлт/);
  });

  it('жёлтый источник для идей разрешён, но позиции нужен зелёный', () => {
    const ideas = { ...chessLesson, sources: [...chessLesson.sources, { sourceId: 'src.yellow-book', locator: 'гл. 3' }] };
    expect(checkLicense(ideas, sources, chessProv).result).toBe('pass');
    const onlyYellow = { ...chessLesson, sources: [{ sourceId: 'src.yellow-book', locator: 'гл. 3' }] };
    expect(checkLicense(onlyYellow, sources, chessProv).note).toMatch(/зелён/);
  });

  it('нет журнала или он не покрывает шаг', () => {
    expect(checkLicense(chessLesson, sources, undefined).note).toMatch(/журнал/);
    const partial = { ...chessProv, positions: [{ step: 1, from: 'design/screens/Puzzle.dc.html' }] };
    expect(checkLicense(chessLesson, sources, partial).note).toMatch(/шаг 2/);
  });

  it('журнал чужого урока', () => {
    expect(checkLicense(chessLesson, sources, russianProv).result).toBe('fail');
  });

  it('цитаты: не больше двух фраз и с локатором', () => {
    const long = { text: 'Раз. Два. Три.', sourceId: 'src.design-mockup', locator: 'с. 1' };
    expect(checkLicense(chessLesson, sources, { ...chessProv, quotes: [long] }).note).toMatch(/фраз/);
    const noLoc = { text: 'Одна фраза.', sourceId: 'src.design-mockup', locator: '' };
    expect(checkLicense(chessLesson, sources, { ...chessProv, quotes: [noLoc] }).note).toMatch(/локатор/);
  });

  it('подсчёт фраз не путает сокращения', () => {
    expect(countSentences('Смотри гл. 3, с. 41.')).toBe(1);
    expect(countSentences('Первая фраза! Вторая фраза?')).toBe(2);
    expect(countSentences('Раз. Два. Три.')).toBe(3);
  });
});

describe('хеш шага', () => {
  const s = step(chessLesson);

  it('sha256 в hex, стабилен', () => {
    expect(stepHash(s)).toMatch(/^[0-9a-f]{64}$/);
    expect(stepHash(s)).toBe(stepHash(JSON.parse(JSON.stringify(s)) as LessonStep));
  });

  it('правка текста, заголовка, режима и текста ошибки не меняет хеш', () => {
    const edited = { ...s, title: 'Другое', text: 'Другой текст', mode: 'solo' as const, mistakes: s.mistakes.map((m) => ({ ...m, text: 'иначе' })) };
    expect(stepHash(edited)).toBe(stepHash(s));
  });

  it('правка хода, позиции, утверждения или пометок меняет хеш', () => {
    const h = stepHash(s);
    expect(stepHash({ ...s, expected: [{ line: ['d1d7'] }] })).not.toBe(h);
    expect(stepHash({ ...s, position: { ...s.position, value: CHESS_FEN.replace(' 0 1', ' 0 2') } })).not.toBe(h);
    expect(stepHash({ ...s, claims: [] })).not.toBe(h);
    expect(stepHash({ ...s, marks: {} })).not.toBe(h);
    expect(stepHash({ ...s, mistakes: [{ move: 'd1d2', text: '' }] })).not.toBe(h);
  });

  it('порядок ключей не важен, отсутствие и undefined — одно и то же', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    const noMarks = { ...s, marks: undefined };
    const { marks: _drop, ...without } = s;
    expect(stepHash(noMarks)).toBe(stepHash(without as LessonStep));
  });
});

describe('отчёт', () => {
  it('статус шага: failed > unverifiable > passed; skip не влияет', () => {
    expect(stepStatus([pass('V1-schema'), { id: 'V3-solution', result: 'fail' }, { id: 'V4-claims', result: 'unverifiable' }])).toBe('failed');
    expect(stepStatus([pass('V1-schema'), { id: 'V4-claims', result: 'unverifiable' }])).toBe('unverifiable');
    expect(stepStatus([pass('V1-schema'), { id: 'V3-solution', result: 'skip' }])).toBe('passed');
    expect(stepStatus([])).toBe('pending');
  });

  it('запись шага несёт ref, хеш, позицию и проверки', () => {
    const item = buildItem(chessLesson, step(chessLesson), [pass('V1-schema'), pass('V2-legal')]);
    expect(item).toMatchObject({ ref: 'chess.T06.L1#1', lessonId: 'chess.T06.L1', step: 1, game: 'chess', status: 'passed', title: 'Смотрим на позицию' });
    expect(item.hash).toBe(stepHash(step(chessLesson)));
    expect(item.marks).toEqual({ d1: 'go', d8: 'go', g8: 'hit' });
  });

  it('статус урока учитывает V5', () => {
    const items = [buildItem(chessLesson, step(chessLesson), [pass('V1-schema')])];
    expect(lessonEntry(chessLesson.id, items, pass('V5-license')).status).toBe('passed');
    expect(lessonEntry(chessLesson.id, items, { id: 'V5-license', result: 'fail' }).status).toBe('failed');
  });

  it('порядок записей: по lessonId, затем по шагу', () => {
    const items = [
      buildItem(russianLesson, step(russianLesson), [pass('V1-schema')]),
      buildItem(chessLesson, step(chessLesson, 1), [pass('V1-schema')]),
      buildItem(chessLesson, step(chessLesson), [pass('V1-schema')]),
    ];
    const report = buildReport({ checkedAt: '2026-12-11', tools: ['b', 'a'], items, lessons: [] });
    expect(report.items.map((i) => i.ref)).toEqual(['chess.T06.L1#1', 'chess.T06.L1#2', 'russian.RO3.L1#1']);
    expect(report.tools).toEqual(['a', 'b']);
  });

  it('--only: заменяет записи урока, сохраняет остальные, выбрасывает удалённые уроки', () => {
    const v = pass('V5-license');
    const old = buildReport({
      checkedAt: 'old',
      tools: ['x'],
      items: [
        buildItem(chessLesson, step(chessLesson), [{ id: 'V2-legal', result: 'fail' }]),
        buildItem(russianLesson, step(russianLesson), [pass('V2-legal')]),
        { ...buildItem(russianLesson, step(russianLesson), [pass('V2-legal')]), ref: 'gone.L1#1', lessonId: 'gone.L1' },
      ],
      lessons: [lessonEntry('chess.T06.L1', [], v), lessonEntry('russian.RO3.L1', [], v), lessonEntry('gone.L1', [], v)],
    });
    const fresh = buildReport({
      checkedAt: 'new',
      tools: ['y'],
      items: [buildItem(chessLesson, step(chessLesson), [pass('V2-legal')])],
      lessons: [lessonEntry('chess.T06.L1', [], v)],
    });
    const merged: ContentReport = mergeReport(old, fresh, ['chess.T06.L1'], allIds);
    expect(merged.items.map((i) => `${i.ref}:${i.status}`)).toEqual(['chess.T06.L1#1:passed', 'russian.RO3.L1#1:passed']);
    expect(merged.lessons.map((l) => l.id)).toEqual(['chess.T06.L1', 'russian.RO3.L1']);
    expect(merged.checkedAt).toBe('new');
    expect(merged.tools).toEqual(['x', 'y']);
  });
});

describe('свежесть отчёта (функция)', () => {
  const v = pass('V5-license');
  const items = chessLesson.steps.map((s) => buildItem(chessLesson, s, [pass('V1-schema')]));
  const good = buildReport({ checkedAt: 'd', tools: [], items, lessons: [lessonEntry(chessLesson.id, items, v)] });

  it('свежий отчёт — без замечаний', () => {
    expect(freshnessIssues([chessLesson], good)).toEqual([]);
  });

  it('нет отчёта при наличии уроков — громкая ошибка; без уроков — норма', () => {
    expect(freshnessIssues([chessLesson], null).join()).toMatch(/report\.json/);
    expect(freshnessIssues([], null)).toEqual([]);
  });

  it('шаг поменяли без перепроверки — хеш устарел', () => {
    const edited = withStep(chessLesson, { expected: [{ line: ['d1d7'] }] });
    expect(freshnessIssues([edited], good).join()).toMatch(/chess\.T06\.L1#1.*хеш/);
  });

  it('шага нет в отчёте', () => {
    const more = { ...chessLesson, steps: [...chessLesson.steps, { ...step(chessLesson), n: 3 }] };
    expect(freshnessIssues([more], good).join()).toMatch(/#3/);
  });

  it('записи удалённого урока — лишние', () => {
    expect(freshnessIssues([], good).join()).toMatch(/нет такого урока/);
  });

  it('approved урок с failed шагом не проходит; draft — проходит', () => {
    const failed = chessLesson.steps.map((s) => buildItem(chessLesson, s, [{ id: 'V2-legal', result: 'fail' }]));
    const bad = buildReport({ checkedAt: 'd', tools: [], items: failed, lessons: [lessonEntry(chessLesson.id, failed, v)] });
    expect(freshnessIssues([chessLesson], bad).join()).toMatch(/approved/);
    expect(freshnessIssues([{ ...chessLesson, status: 'draft' }], bad)).toEqual([]);
  });

  it('approved урок с проваленной V5 не проходит', () => {
    const bad = { ...good, lessons: [lessonEntry(chessLesson.id, items, { id: 'V5-license', result: 'fail' })] };
    expect(freshnessIssues([chessLesson], bad).join()).toMatch(/approved/);
  });
});
