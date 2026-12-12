/**
 * Карта курса (веха M6, экран «Курс»): темы игры по кругам и этапам, состояние каждой темы.
 *
 * Круги — вариант Б из CURRICULUM §2: в каждом круге этапы 1–4 с темами своего уровня, этап 0 «Правила» — в первом.
 * Пока у большинства тем нет урока, связи «нужно до» темы не закрывают: иначе курс упирается в тему
 * без урока. Тема без проверенного урока — «скоро», остальные открыты, первая непройденная — «сейчас».
 */
import type { Topic } from '../content/types';
import type { GameId } from '../puzzles/types';
import type { CatalogLesson } from './catalog';
import type { DayKey, ExamRecord } from '../progress/types';
import { examStatus, type ExamStatus } from './exam';
import { STAGES, circleLevels, circleOf, examId, stageKey } from './structure';

export type NodeState = 'done' | 'now' | 'open' | 'soon';

export interface CourseNode {
  readonly id: string;
  readonly title: string;
  readonly state: NodeState;
  /** Урок, который откроет тема: первый непройденный, у пройденной — первый (повтор). */
  readonly lessonId: string | null;
  /** Есть урок, ещё не утверждённый владельцем. */
  readonly draft: boolean;
}

/** Экзамен этапа: есть, если у тем этапа есть практика (из неё собираются задачи). */
export interface StageExam {
  readonly id: string;
  readonly status: ExamStatus;
  readonly record: ExamRecord | null;
}

export interface CourseStage {
  readonly n: number;
  readonly name: string;
  readonly nodes: readonly CourseNode[];
  readonly done: number;
  readonly exam: StageExam | null;
}

/** Итоги экзаменов и сегодняшний день: «не сдан сегодня» — пересдача завтра. */
export interface ExamProgress {
  readonly records: Readonly<Record<string, ExamRecord>>;
  readonly today: DayKey;
}

export interface CourseCircle {
  readonly n: number;
  /** Уровни круга, например «У0–У2». */
  readonly levels: string;
  readonly stages: readonly CourseStage[];
}

export interface CourseMap {
  readonly circles: readonly CourseCircle[];
  readonly done: number;
  readonly total: number;
  readonly now: CourseNode | null;
  /** Уроки игры, не прошедшие проверку движком. */
  readonly failed: readonly CatalogLesson[];
}

/** Проверенные уроки темы: сначала в порядке `lessonIds`, затем остальные по id. */
function topicLessons(topic: Topic, catalog: readonly CatalogLesson[]): CatalogLesson[] {
  const rank = (id: string): number => {
    const i = topic.lessonIds.indexOf(id);
    return i === -1 ? topic.lessonIds.length : i;
  };
  return catalog
    .filter((c) => c.verified && c.lesson.topic === topic.id)
    .sort((a, b) => rank(a.lesson.id) - rank(b.lesson.id) || a.lesson.id.localeCompare(b.lesson.id, 'en'));
}

function baseNode(topic: Topic, catalog: readonly CatalogLesson[], completed: Readonly<Record<string, number>>): CourseNode {
  const lessons = topicLessons(topic, catalog);
  const isDone = (c: CatalogLesson): boolean => c.lesson.id in completed;
  const next = lessons.find((c) => !isDone(c)) ?? lessons[0];
  const state: NodeState = lessons.length === 0 ? 'soon' : lessons.every(isDone) ? 'done' : 'open';
  return {
    id: topic.id,
    title: topic.title,
    state,
    lessonId: next?.lesson.id ?? null,
    draft: lessons.some((c) => c.lesson.status === 'draft'),
  };
}

function stageExam(game: GameId, circle: number, stage: number, topics: readonly Topic[], exams: ExamProgress): StageExam | null {
  if (!topics.some((t) => t.practice !== undefined)) return null;
  const id = examId(game, circle, stage);
  const record = exams.records[id] ?? null;
  return { id, status: examStatus(record ?? undefined, exams.today), record };
}

const NO_EXAMS: ExamProgress = { records: {}, today: '' };

/**
 * Карта игры. «Сейчас» — первая открытая тема по порядку кругов и этапов; этап со сданным экзаменом
 * («тест на пропуск») её не получает — ученик уже показал, что знает этап.
 */
export function buildCourse(
  game: GameId,
  topics: readonly Topic[],
  catalog: readonly CatalogLesson[],
  completed: Readonly<Record<string, number>>,
  exams: ExamProgress = NO_EXAMS,
): CourseMap {
  const own = topics.filter((t) => t.game === game && STAGES.some((s) => s.key === stageKey(t)));
  const circleNumbers = [...new Set(own.map(circleOf))].sort((a, b) => a - b);

  let nowId: string | null = null;
  const circles = circleNumbers.map((n): CourseCircle => {
    const inCircle = own.filter((t) => circleOf(t) === n);
    const stages = STAGES.flatMap((st): CourseStage[] => {
      const stageTopics = inCircle.filter((t) => stageKey(t) === st.key);
      // Этап 0 есть только там, где у него есть темы; этапы 1–4 — в каждом круге (CURRICULUM §2).
      if (st.n === 0 && stageTopics.length === 0) return [];
      const exam = stageExam(game, n, st.n, stageTopics, exams);
      const skipped = exam?.status === 'passed';
      const nodes = stageTopics.map((t) => {
        const node = baseNode(t, catalog, completed);
        if (node.state !== 'open' || nowId !== null || skipped) return node;
        nowId = node.id;
        return { ...node, state: 'now' as const };
      });
      return [{ n: st.n, name: st.name, nodes, done: nodes.filter((x) => x.state === 'done').length, exam }];
    });
    return { n, levels: circleLevels(game, n), stages };
  });

  const all = circles.flatMap((c) => c.stages.flatMap((s) => s.nodes));
  return {
    circles,
    done: all.filter((x) => x.state === 'done').length,
    total: all.length,
    now: all.find((x) => x.state === 'now') ?? null,
    failed: catalog.filter((c) => c.lesson.game === game && !c.verified),
  };
}
