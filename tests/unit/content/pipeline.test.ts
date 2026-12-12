// @vitest-environment node
/**
 * Конвейер контента (модуль P вехи M4): V1 схема, V2 легальность, V5 лицензия, хеш шага, отчёт.
 * Позиции — из макетов: шахматы `Puzzle.dc.html` (Лd8#), русские шашки — задача из 07 §5.2.
 */
import { describe, expect, it } from 'vitest';
import { fenFromAlgebraic } from '../../../src/draughts/ui/setup';
import type { CheckResult, Lesson, LessonStep, Provenance, ReportItem, Source, Topic } from '../../../src/content/types';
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
import { canonicalJson, lessonHash, stepHash, type LessonInputs } from '../../../src/content/validate/hash';
import {
  buildItem,
  buildReport,
  failedApproved,
  freshnessIssues,
  lessonEntry,
  mergeReport,
  NO_ENGINE_BY,
  preserveEngineVerdicts,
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
const inputs: LessonInputs = { topics, sources, provenance: new Map([chessProv, russianProv].map((p) => [p.id, p] as const)) };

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

describe('V2 легальность: шахматы — тонкости FEN', () => {
  const at = (fen: string): LessonStep => ({ ...step(chessLesson), position: { format: 'fen', value: fen }, expected: [], mistakes: [], marks: undefined });

  it('шах стороне, которая не ходит, — позиция невозможна', () => {
    // Ход белых, а чёрный король на e8 под шахом ладьи e1.
    const r = checkLegal(at('4k3/8/8/8/8/8/8/K3R3 w - - 0 1'), 'chess');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/шах/);
  });

  it('взятие на проходе: поле должно быть согласовано', () => {
    // Чёрная пешка только что сходила e7-e5: поле e6 законно.
    expect(checkLegal(at('4k3/8/8/4pP2/8/8/8/4K3 w - e6 0 1'), 'chess').result).toBe('pass');
    // Пешки на e5 нет — e6 не может быть полем взятия на проходе.
    const r = checkLegal(at('4k3/8/8/5P2/8/8/8/4K3 w - e6 0 1'), 'chess');
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/проход/);
    // Поле за пешкой (e7) занято.
    expect(checkLegal(at('4k3/4p3/8/4pP2/8/8/8/4K3 w - e6 0 1'), 'chess').result).toBe('fail');
  });

  it('права рокировки: король и ладья на своих полях', () => {
    expect(checkLegal(at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'chess').result).toBe('pass');
    const noRook = checkLegal(at('r3k3/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'chess');
    expect(noRook.result).toBe('fail');
    expect(noRook.note).toMatch(/рокиров/);
    expect(checkLegal(at('r3k2r/8/8/8/8/8/8/R4K1R w K - 0 1'), 'chess').result).toBe('fail');
  });

  it('каждая линия и ошибка разбираются с позиции шага, а не продолжают друг друга', () => {
    const twice = { ...step(chessLesson), expected: [{ line: ['d1d8'] }, { line: ['d1d8'] }], mistakes: [{ move: 'd1d2', text: '' }] };
    expect(checkLegal(twice, 'chess').result).toBe('pass');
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
  const withSource = (id: string): Lesson => ({ ...chessLesson, sources: [...chessLesson.sources, { sourceId: id, locator: 'гл. 3' }] });
  const withFrom = (from: string): Provenance => ({ ...chessProv, positions: [{ step: 1, from }, { step: 2, from: 'lichess:00Mbv' }] });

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
    expect(checkLicense(withSource('src.red-site'), sources, chessProv).note).toMatch(/красн/);
  });

  it('жёлтый источник для идей разрешён', () => {
    expect(checkLicense(withSource('src.yellow-book'), sources, chessProv).result).toBe('pass');
  });

  it('происхождение позиции: известные префиксы ведут к зелёным карточкам', () => {
    for (const from of ['lichess:00Mbv', 'design/screens/Puzzle.dc.html:145', 'src.design-mockup: макет, экран 2']) {
      expect(checkLicense(chessLesson, sources, withFrom(from)).result, from).toBe('pass');
    }
    expect(checkLicense(russianLesson, sources, { ...russianProv, positions: [{ step: 1, from: 'gen:draughts-core seed 7' }] }).result).toBe('pass');
  });

  it('позиция из жёлтого источника запрещена', () => {
    const r = checkLicense(withSource('src.yellow-book'), sources, withFrom('src.yellow-book: с. 41'));
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/жёлт/);
  });

  it('нераспознанное происхождение и неизвестная карточка — fail', () => {
    expect(checkLicense(chessLesson, sources, withFrom('из книги, с. 41')).note).toMatch(/не распознано/);
    expect(checkLicense(chessLesson, sources, withFrom('src.nowhere: с. 1')).note).toMatch(/src\.nowhere/);
    // gen: ведёт к src.draughts-core; без карточки — fail.
    const noCore = sources.filter((s) => s.id !== 'src.draughts-core');
    expect(checkLicense(chessLesson, noCore, withFrom('gen:seed 1')).note).toMatch(/src\.draughts-core/);
  });

  it('нет журнала или он не покрывает шаг', () => {
    expect(checkLicense(chessLesson, sources, undefined).note).toMatch(/журнал/);
    const partial = { ...chessProv, positions: [{ step: 1, from: 'design/screens/Puzzle.dc.html' }] };
    expect(checkLicense(chessLesson, sources, partial).note).toMatch(/шаг 2/);
  });

  it('журнал чужого урока', () => {
    expect(checkLicense(chessLesson, sources, russianProv).result).toBe('fail');
  });

  it('approved урок требует проверки владельцем: reviewedBy и reviewedAt', () => {
    const unreviewed = { ...chessProv, reviewedBy: null, reviewedAt: null };
    const r = checkLicense(chessLesson, sources, unreviewed);
    expect(r.result).toBe('fail');
    expect(r.note).toMatch(/владел/);
    expect(checkLicense(chessLesson, sources, { ...chessProv, reviewedAt: null }).result).toBe('fail');
    expect(checkLicense({ ...chessLesson, status: 'draft' }, sources, unreviewed).result).toBe('pass');
  });

  it('цитаты: не больше двух фраз и с локатором', () => {
    const long = { text: 'Раз. Два. Три.', sourceId: 'src.design-mockup', locator: 'с. 1' };
    expect(checkLicense(chessLesson, sources, { ...chessProv, quotes: [long] }).note).toMatch(/фраз/);
    const noLoc = { text: 'Одна фраза.', sourceId: 'src.design-mockup', locator: '' };
    expect(checkLicense(chessLesson, sources, { ...chessProv, quotes: [noLoc] }).note).toMatch(/локатор/);
  });

  it('подсчёт фраз: сокращения из списка не рвут фразу', () => {
    expect(countSentences('Смотри гл. 3, с. 41.')).toBe(1);
    expect(countSentences('Это, т. е. вилка, см. п. 2 и ст. 5.')).toBe(1);
    expect(countSentences('Первая фраза! Вторая фраза?')).toBe(2);
    expect(countSentences('Раз. Два. Три.')).toBe(3);
  });

  it('подсчёт фраз: граница и перед цифрой, строчной буквой, тире', () => {
    expect(countSentences('Белые начинают. 1. Лd8 мат.')).toBe(3);
    expect(countSentences('Раз. два.')).toBe(2);
    expect(countSentences('Ход сделан. — Теперь мат.')).toBe(2);
  });
});

describe('хеш шага', () => {
  const s = step(chessLesson);

  it('sha256 в hex, стабилен', () => {
    expect(stepHash(s, 'chess')).toMatch(/^[0-9a-f]{64}$/);
    expect(stepHash(s, 'chess')).toBe(stepHash(JSON.parse(JSON.stringify(s)) as LessonStep, 'chess'));
  });

  it('правка текста, заголовка, режима и текста ошибки не меняет хеш', () => {
    const edited = { ...s, title: 'Другое', text: 'Другой текст', mode: 'solo' as const, mistakes: s.mistakes.map((m) => ({ ...m, text: 'иначе' })) };
    expect(stepHash(edited, 'chess')).toBe(stepHash(s, 'chess'));
  });

  it('правка хода, позиции, утверждения, пометок или игры меняет хеш', () => {
    const h = stepHash(s, 'chess');
    expect(stepHash({ ...s, expected: [{ line: ['d1d7'] }] }, 'chess')).not.toBe(h);
    expect(stepHash({ ...s, position: { ...s.position, value: CHESS_FEN.replace(' 0 1', ' 0 2') } }, 'chess')).not.toBe(h);
    expect(stepHash({ ...s, claims: [] }, 'chess')).not.toBe(h);
    expect(stepHash({ ...s, marks: {} }, 'chess')).not.toBe(h);
    expect(stepHash({ ...s, mistakes: [{ move: 'd1d2', text: '' }] }, 'chess')).not.toBe(h);
    const r = step(russianLesson);
    expect(stepHash(r, 'russian')).not.toBe(stepHash(r, 'international'));
  });

  it('порядок ключей не важен, отсутствие и undefined — одно и то же', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    const noMarks = { ...s, marks: undefined };
    const { marks: _drop, ...without } = s;
    expect(stepHash(noMarks, 'chess')).toBe(stepHash(without as LessonStep, 'chess'));
  });
});

describe('хеш входов урока (V1/V5 зависят от других файлов)', () => {
  const h = lessonHash(chessLesson, inputs);

  it('стабилен и не зависит от текста шагов и названия урока', () => {
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(lessonHash({ ...withStep(chessLesson, { text: 'другой' }), title: 'Иначе' }, inputs)).toBe(h);
  });

  it('меняется от игры, темы, источников урока, provenanceId и статуса', () => {
    expect(lessonHash({ ...chessLesson, game: 'russian' }, inputs)).not.toBe(h);
    expect(lessonHash({ ...chessLesson, topic: 'russian.RO3' }, inputs)).not.toBe(h);
    expect(lessonHash({ ...chessLesson, sources: [] }, inputs)).not.toBe(h);
    expect(lessonHash({ ...chessLesson, provenanceId: 'prov.x' }, inputs)).not.toBe(h);
    expect(lessonHash({ ...chessLesson, status: 'draft' }, inputs)).not.toBe(h);
  });

  it('меняется от журнала, карточек источников и темы', () => {
    const prov = new Map(inputs.provenance);
    prov.set(chessProv.id, { ...chessProv, reviewedBy: null });
    expect(lessonHash(chessLesson, { ...inputs, provenance: prov })).not.toBe(h);
    const recolored = sources.map((x) => (x.id === 'src.design-mockup' ? { ...x, license: { ...x.license, light: 'yellow' as const } } : x));
    expect(lessonHash(chessLesson, { ...inputs, sources: recolored })).not.toBe(h);
    const retitled = topics.map((t) => (t.id === 'chess.T06' ? { ...t, requires: ['chess.R05'] } : t));
    expect(lessonHash(chessLesson, { ...inputs, topics: retitled })).not.toBe(h);
  });

  it('не меняется от чужих карточек и тем', () => {
    const more = [...sources, { ...sources[0]!, id: 'src.other' }];
    expect(lessonHash(chessLesson, { ...inputs, sources: more })).toBe(h);
    expect(lessonHash(chessLesson, { ...inputs, topics: topics.filter((t) => t.id === 'chess.T06') })).toBe(h);
  });
});

const entry = (lesson: Lesson, items: readonly ReportItem[], v5: CheckResult) =>
  lessonEntry(lesson.id, items, v5, lessonHash(lesson, inputs));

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
    expect(item.hash).toBe(stepHash(step(chessLesson), 'chess'));
    expect(item.marks).toEqual({ d1: 'go', d8: 'go', g8: 'hit' });
  });

  it('итог урока учитывает V5 и несёт хеш входов', () => {
    const items = [buildItem(chessLesson, step(chessLesson), [pass('V1-schema')])];
    expect(entry(chessLesson, items, pass('V5-license'))).toMatchObject({ status: 'passed', hash: lessonHash(chessLesson, inputs) });
    expect(entry(chessLesson, items, { id: 'V5-license', result: 'fail' }).status).toBe('failed');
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
    const gone = { ...buildItem(russianLesson, step(russianLesson), [pass('V2-legal')]), ref: 'gone.L1#1', lessonId: 'gone.L1' };
    const old = buildReport({
      checkedAt: 'old',
      tools: ['x'],
      items: [buildItem(chessLesson, step(chessLesson), [{ id: 'V2-legal', result: 'fail' }]), buildItem(russianLesson, step(russianLesson), [pass('V2-legal')]), gone],
      lessons: [entry(chessLesson, [], v), entry(russianLesson, [], v), { ...entry(russianLesson, [], v), id: 'gone.L1' }],
    });
    const fresh = buildReport({
      checkedAt: 'new',
      tools: ['y'],
      items: [buildItem(chessLesson, step(chessLesson), [pass('V2-legal')])],
      lessons: [entry(chessLesson, [], v)],
    });
    const merged = mergeReport(old, fresh, ['chess.T06.L1'], allIds);
    expect(merged.items.map((i) => `${i.ref}:${i.status}`)).toEqual(['chess.T06.L1#1:passed', 'russian.RO3.L1#1:passed']);
    expect(merged.lessons.map((l) => l.id)).toEqual(['chess.T06.L1', 'russian.RO3.L1']);
    expect(merged.checkedAt).toBe('new');
    expect(merged.tools).toEqual(['x', 'y']);
  });
});

describe('прогон без Stockfish', () => {
  const noEngine = (id: 'V3-solution' | 'V4-claims'): CheckResult => ({ id, result: 'unverifiable', by: NO_ENGINE_BY, note: 'Stockfish не найден' });
  const engine = (id: 'V3-solution' | 'V4-claims', result: 'pass' | 'fail'): CheckResult => ({ id, result, by: 'stockfish 19, depth 18, threads 1' });
  const v5 = pass('V5-license');
  const report = (checks: readonly CheckResult[], lesson = chessLesson) => {
    const items = lesson.steps.map((s) => buildItem(lesson, s, [pass('V1-schema'), pass('V2-legal'), ...checks]));
    return buildReport({ checkedAt: 'd', tools: [], items, lessons: [entry(lesson, items, v5)] });
  };

  it('прежний вердикт движка не затирается «Stockfish не найден», если шаг не менялся', () => {
    const before = report([engine('V3-solution', 'fail'), engine('V4-claims', 'pass')]);
    const after = preserveEngineVerdicts(report([noEngine('V3-solution'), noEngine('V4-claims')]), before);
    const first = after.items[0]!;
    expect(first.checks.find((c) => c.id === 'V3-solution')).toMatchObject({ result: 'fail' });
    expect(first.checks.find((c) => c.id === 'V4-claims')).toMatchObject({ result: 'pass' });
    expect(first.status).toBe('failed');
    expect(after.lessons[0]!.status).toBe('failed');
  });

  it('если шаг изменился, прежний вердикт устарел и не переносится', () => {
    const before = report([engine('V3-solution', 'pass'), engine('V4-claims', 'pass')]);
    const edited = withStep(chessLesson, { claims: [] });
    const after = preserveEngineVerdicts(report([noEngine('V3-solution'), noEngine('V4-claims')], edited), before);
    expect(after.items[0]!.status).toBe('unverifiable');
  });

  it('approved шахматный урок с «Stockfish не найден» — ошибка; шашечная недостаточная глубина — нет', () => {
    const r = report([noEngine('V3-solution'), engine('V4-claims', 'pass')]);
    expect(failedApproved([chessLesson], r)).toEqual(['chess.T06.L1']);
    expect(freshnessIssues([chessLesson], r, inputs).join()).toMatch(/Stockfish/);
    const deep: CheckResult = { id: 'V3-solution', result: 'unverifiable', by: 'draughts-search, 10 полуходов', note: 'не хватило глубины' };
    const approvedRussian = { ...russianLesson, status: 'approved' as const };
    const rr = report([deep], approvedRussian);
    expect(failedApproved([approvedRussian], rr)).toEqual([]);
  });
});

describe('свежесть отчёта (функция)', () => {
  const v = pass('V5-license');
  const items = chessLesson.steps.map((s) => buildItem(chessLesson, s, [pass('V1-schema')]));
  const good = buildReport({ checkedAt: 'd', tools: [], items, lessons: [entry(chessLesson, items, v)] });

  it('свежий отчёт — без замечаний', () => {
    expect(freshnessIssues([chessLesson], good, inputs)).toEqual([]);
  });

  it('нет отчёта при наличии уроков — громкая ошибка; без уроков — норма', () => {
    expect(freshnessIssues([chessLesson], null, inputs).join()).toMatch(/report\.json/);
    expect(freshnessIssues([], null, inputs)).toEqual([]);
  });

  it('шаг поменяли без перепроверки — хеш устарел', () => {
    const edited = withStep(chessLesson, { expected: [{ line: ['d1d7'] }] });
    expect(freshnessIssues([edited], good, inputs).join()).toMatch(/chess\.T06\.L1#1.*хеш/);
  });

  it('поменяли журнал, карточку источника или тему — входы урока устарели', () => {
    const prov = new Map(inputs.provenance);
    prov.set(chessProv.id, { ...chessProv, positions: [] });
    expect(freshnessIssues([chessLesson], good, { ...inputs, provenance: prov }).join()).toMatch(/chess\.T06\.L1:.*входы/);
    const noLesson = { ...good, lessons: good.lessons.map((l) => ({ ...l, hash: undefined as unknown as string })) };
    expect(freshnessIssues([chessLesson], noLesson, inputs).join()).toMatch(/входы/);
  });

  it('шага нет в отчёте', () => {
    const more = { ...chessLesson, steps: [...chessLesson.steps, { ...step(chessLesson), n: 3 }] };
    expect(freshnessIssues([more], good, inputs).join()).toMatch(/#3/);
  });

  it('записи удалённого урока — лишние', () => {
    expect(freshnessIssues([], good, inputs).join()).toMatch(/нет такого урока/);
  });

  it('approved урок с failed шагом не проходит; draft — проходит', () => {
    const failed = chessLesson.steps.map((s) => buildItem(chessLesson, s, [{ id: 'V2-legal', result: 'fail' }]));
    const bad = buildReport({ checkedAt: 'd', tools: [], items: failed, lessons: [entry(chessLesson, failed, v)] });
    expect(freshnessIssues([chessLesson], bad, inputs).join()).toMatch(/approved/);
    const draft = { ...chessLesson, status: 'draft' as const };
    const badDraft = { ...bad, lessons: [entry(draft, failed, v)] };
    expect(freshnessIssues([draft], badDraft, inputs)).toEqual([]);
  });

  it('approved урок с проваленной V5 не проходит', () => {
    const bad = { ...good, lessons: [entry(chessLesson, items, { id: 'V5-license', result: 'fail' })] };
    expect(freshnessIssues([chessLesson], bad, inputs).join()).toMatch(/approved/);
  });
});
