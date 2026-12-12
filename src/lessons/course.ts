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

export interface CourseStage {
  readonly n: number;
  readonly name: string;
  readonly nodes: readonly CourseNode[];
  readonly done: number;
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

/** Этапы по макету Course.dc.html плюс этап 0 (CURRICULUM §1 п. 1). Ключ — вторая часть `topic.stage`. */
const STAGES: readonly { readonly key: string; readonly n: number; readonly name: string }[] = [
  { key: 'rules', n: 0, name: 'Правила' },
  { key: 'tactics', n: 1, name: 'Тактика' },
  { key: 'opening', n: 2, name: 'Дебют' },
  { key: 'strategy', n: 3, name: 'Стратегия' },
  { key: 'endgame', n: 4, name: 'Эндшпиль' },
];

/** Границы кругов (CURRICULUM §2, вариант Б): верхний уровень каждого круга и подпись. */
const CIRCLES: Readonly<Record<GameId, readonly { readonly upTo: number; readonly levels: string }[]>> = {
  chess: [
    { upTo: 2, levels: 'У0–У2' },
    { upTo: 4, levels: 'У3–У4' },
    { upTo: 5, levels: 'У5' },
  ],
  russian: [
    { upTo: 1, levels: 'L0–L1' },
    { upTo: 2, levels: 'L2' },
    { upTo: 3, levels: 'L3' },
  ],
  international: [
    { upTo: 3, levels: 'М1–М3' },
    { upTo: 4, levels: 'М4' },
    { upTo: 6, levels: 'М5–М6' },
  ],
};

/** Круг темы: явный `circle` или первый уровень из `level` («У4–5» → 4 → круг 2). */
export function circleOf(topic: Topic): number {
  if (topic.circle !== undefined && topic.circle >= 1) return topic.circle;
  const digit = /\d/.exec(topic.level);
  if (!digit) return 1;
  const level = Number(digit[0]);
  const bounds = CIRCLES[topic.game];
  const i = bounds.findIndex((c) => level <= c.upTo);
  return i === -1 ? bounds.length : i + 1;
}

const stageKey = (topic: Topic): string => topic.stage.split('.')[1] ?? '';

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

export function buildCourse(
  game: GameId,
  topics: readonly Topic[],
  catalog: readonly CatalogLesson[],
  completed: Readonly<Record<string, number>>,
): CourseMap {
  const own = topics.filter((t) => t.game === game && STAGES.some((s) => s.key === stageKey(t)));
  const circleNumbers = [...new Set(own.map(circleOf))].sort((a, b) => a - b);

  let nowId: string | null = null;
  const circles = circleNumbers.map((n): CourseCircle => {
    const inCircle = own.filter((t) => circleOf(t) === n);
    const stages = STAGES.flatMap((st): CourseStage[] => {
      const nodes = inCircle
        .filter((t) => stageKey(t) === st.key)
        .map((t) => {
          const node = baseNode(t, catalog, completed);
          if (node.state !== 'open' || nowId !== null) return node;
          nowId = node.id;
          return { ...node, state: 'now' as const };
        });
      // Этап 0 есть только там, где у него есть темы; этапы 1–4 — в каждом круге (CURRICULUM §2).
      if (st.n === 0 && nodes.length === 0) return [];
      return [{ n: st.n, name: st.name, nodes, done: nodes.filter((x) => x.state === 'done').length }];
    });
    return { n, levels: CIRCLES[game][n - 1]?.levels ?? '', stages };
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
