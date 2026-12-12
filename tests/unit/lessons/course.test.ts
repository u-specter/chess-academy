import { describe, expect, it } from 'vitest';
import type { Lesson, Topic } from '../../../src/content/types';
import type { CatalogLesson } from '../../../src/lessons/catalog';
import { buildCourse, type CourseNode } from '../../../src/lessons/course';
import { circleOf } from '../../../src/lessons/structure';
import TOPICS from '../../../src/content/data/topics.json';

const topics = TOPICS as unknown as Topic[];

function topic(id: string, stage: string, level: string, extra: Partial<Topic> = {}): Topic {
  const game = id.split('.')[0] as Topic['game'];
  return { id, game, stage: `${game}.${stage}`, title: id, goal: '', level, lessonIds: [], status: 'draft', ...extra };
}

function entry(id: string, verified = true, status: Lesson['status'] = 'draft'): CatalogLesson {
  const [game, t] = id.split('.');
  const lesson = { id, topic: `${game}.${t}`, game, title: id, steps: [], sources: [], provenanceId: 'p', status } as unknown as Lesson;
  return { lesson, topic: null, verified, sources: [] };
}

const nodes = (map: ReturnType<typeof buildCourse>): CourseNode[] => map.circles.flatMap((c) => c.stages.flatMap((s) => s.nodes));

describe('circleOf', () => {
  it('берёт круг из уровня по границам CURRICULUM §2 (вариант Б)', () => {
    expect(circleOf(topic('chess.A', 'rules', 'У0'))).toBe(1);
    expect(circleOf(topic('chess.A', 'tactics', 'У2'))).toBe(1);
    expect(circleOf(topic('chess.A', 'tactics', 'У3'))).toBe(2);
    expect(circleOf(topic('chess.A', 'tactics', 'У4–5'))).toBe(2);
    expect(circleOf(topic('chess.A', 'tactics', 'У5'))).toBe(3);
    expect(circleOf(topic('russian.A', 'rules', 'L1'))).toBe(1);
    expect(circleOf(topic('russian.A', 'rules', 'L2'))).toBe(2);
    expect(circleOf(topic('international.A', 'rules', 'М3'))).toBe(1);
    expect(circleOf(topic('international.A', 'rules', 'М4'))).toBe(2);
    expect(circleOf(topic('international.A', 'rules', 'М6'))).toBe(3);
  });

  it('явный круг темы важнее уровня; уровень без цифры — первый круг', () => {
    expect(circleOf(topic('chess.A', 'tactics', 'У0', { circle: 2 }))).toBe(2);
    expect(circleOf(topic('chess.A', 'tactics', '?'))).toBe(1);
  });
});

describe('buildCourse', () => {
  it('этап 0 и четыре этапа круга идут по порядку, пустые этапы остаются без тем', () => {
    const map = buildCourse('chess', [topic('chess.R1', 'rules', 'У0'), topic('chess.T1', 'tactics', 'У1')], [], {});
    expect(map.circles).toHaveLength(1);
    const c = map.circles[0]!;
    expect(c.levels).toBe('У0–У2');
    expect(c.stages.map((s) => [s.n, s.name, s.nodes.length])).toEqual([
      [0, 'Правила', 1],
      [1, 'Тактика', 1],
      [2, 'Дебют', 0],
      [3, 'Стратегия', 0],
      [4, 'Эндшпиль', 0],
    ]);
  });

  it('в следующих кругах этапа 0 нет, если в нём нет тем', () => {
    const map = buildCourse('chess', [topic('chess.R1', 'rules', 'У0'), topic('chess.T9', 'tactics', 'У3')], [], {});
    expect(map.circles.map((c) => c.n)).toEqual([1, 2]);
    expect(map.circles[1]!.levels).toBe('У3–У4');
    expect(map.circles[1]!.stages.map((s) => s.n)).toEqual([1, 2, 3, 4]);
  });

  it('тема без проверенного урока — «скоро», первая открытая — «сейчас», остальные открыты', () => {
    const list = [topic('chess.R1', 'rules', 'У0'), topic('chess.R2', 'rules', 'У0'), topic('chess.T1', 'tactics', 'У1')];
    const map = buildCourse('chess', list, [entry('chess.R2.L1'), entry('chess.T1.L1')], {});
    expect(nodes(map).map((n) => [n.id, n.state, n.lessonId])).toEqual([
      ['chess.R1', 'soon', null],
      ['chess.R2', 'now', 'chess.R2.L1'],
      ['chess.T1', 'open', 'chess.T1.L1'],
    ]);
    expect(map.now?.id).toBe('chess.R2');
  });

  it('пройденная тема — done и ведёт на урок для повтора, «сейчас» сдвигается дальше', () => {
    const list = [topic('chess.R2', 'rules', 'У0'), topic('chess.T1', 'tactics', 'У1')];
    const map = buildCourse('chess', list, [entry('chess.R2.L1'), entry('chess.T1.L1')], { 'chess.R2.L1': 1 });
    expect(nodes(map).map((n) => [n.id, n.state, n.lessonId])).toEqual([
      ['chess.R2', 'done', 'chess.R2.L1'],
      ['chess.T1', 'now', 'chess.T1.L1'],
    ]);
    expect([map.done, map.total]).toEqual([1, 2]);
    expect(map.circles[0]!.stages[0]!.done).toBe(1);
  });

  it('в теме с несколькими уроками ведёт на первый непройденный, порядок — из lessonIds', () => {
    const list = [topic('chess.T1', 'tactics', 'У1', { lessonIds: ['chess.T1.L2', 'chess.T1.L1'] })];
    const lessons = [entry('chess.T1.L1'), entry('chess.T1.L2')];
    expect(nodes(buildCourse('chess', list, lessons, {}))[0]!.lessonId).toBe('chess.T1.L2');
    const half = buildCourse('chess', list, lessons, { 'chess.T1.L2': 1 });
    expect(nodes(half)[0]).toMatchObject({ state: 'now', lessonId: 'chess.T1.L1' });
  });

  it('урок, не прошедший проверку, не открывает тему и попадает в список «не прошли проверку»', () => {
    const list = [topic('chess.T2', 'tactics', 'У1')];
    const map = buildCourse('chess', list, [entry('chess.T2.mockup', false)], {});
    expect(nodes(map)[0]).toMatchObject({ state: 'soon', lessonId: null });
    expect(map.failed.map((f) => f.lesson.id)).toEqual(['chess.T2.mockup']);
  });

  it('черновик помечен, утверждённый урок — нет; чужие игры не попадают на карту', () => {
    const list = [topic('chess.T1', 'tactics', 'У1'), topic('chess.T2', 'tactics', 'У1'), topic('russian.A1', 'rules', 'L0')];
    const map = buildCourse('chess', list, [entry('chess.T1.L1'), entry('chess.T2.L1', true, 'approved'), entry('russian.A1.L1')], {});
    expect(nodes(map).map((n) => [n.id, n.draft])).toEqual([
      ['chess.T1', true],
      ['chess.T2', false],
    ]);
    expect(map.total).toBe(2);
  });

  it('тема с неизвестным этапом не ломает карту', () => {
    const map = buildCourse('chess', [topic('chess.X1', 'misc', 'У1'), topic('chess.T1', 'tactics', 'У1')], [], {});
    expect(nodes(map).map((n) => n.id)).toEqual(['chess.T1']);
    expect(map.total).toBe(1);
  });

  it('на настоящих данных: у каждой игры есть «сейчас», все темы на карте', () => {
    for (const game of ['chess', 'russian', 'international'] as const) {
      const own = topics.filter((t) => t.game === game);
      const lessons = own.flatMap((t) => t.lessonIds.map((id) => entry(id)));
      const map = buildCourse(game, topics, lessons, {});
      expect(nodes(map)).toHaveLength(own.length);
      expect(map.now).not.toBeNull();
    }
  });

  it('экзамен есть у этапа с практикой; статус по итогу и дню', () => {
    const practice = { source: 'generated' as const, motifs: ['a'], size: 4 };
    const list = [topic('chess.R1', 'rules', 'У0', { practice }), topic('chess.T1', 'tactics', 'У1')];
    const rec = { day: '2026-12-12', at: 0, score: 5, size: 10, passed: false };
    const today = buildCourse('chess', list, [], {}, { records: { 'chess.c1.s0': rec }, today: '2026-12-12' });
    const [rules, tactics] = today.circles[0]!.stages;
    expect(rules!.exam).toEqual({ id: 'chess.c1.s0', status: 'retake', record: rec });
    expect(tactics!.exam).toBeNull();
    const tomorrow = buildCourse('chess', list, [], {}, { records: { 'chess.c1.s0': rec }, today: '2026-12-13' });
    expect(tomorrow.circles[0]!.stages[0]!.exam?.status).toBe('open');
  });

  it('сданный экзамен — «тест на пропуск»: «сейчас» уходит на следующий этап, уроки не отмечаются', () => {
    const practice = { source: 'generated' as const, motifs: ['a'], size: 4 };
    const list = [topic('chess.R1', 'rules', 'У0', { practice }), topic('chess.T1', 'tactics', 'У1')];
    const lessons = [entry('chess.R1.L1'), entry('chess.T1.L1')];
    const passed = { day: '2026-12-12', at: 0, score: 9, size: 10, passed: true };
    const map = buildCourse('chess', list, lessons, {}, { records: { 'chess.c1.s0': passed }, today: '2026-12-12' });
    expect(nodes(map).map((n) => [n.id, n.state])).toEqual([
      ['chess.R1', 'open'],
      ['chess.T1', 'now'],
    ]);
    expect(map.done).toBe(0);
  });
});
