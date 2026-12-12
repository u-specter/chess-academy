/**
 * Устройство курса: этапы, круги и id экзаменов (CURRICULUM §1–§2, вариант Б «круги по уровням»).
 * Общее для карты курса и экзамена.
 */
import type { Topic } from '../content/types';
import type { GameId } from '../puzzles/types';

/** Этапы по макету Course.dc.html плюс этап 0 (CURRICULUM §1 п. 1). Ключ — вторая часть `topic.stage`. */
export const STAGES: readonly { readonly key: string; readonly n: number; readonly name: string }[] = [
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

export const stageKey = (topic: Topic): string => topic.stage.split('.')[1] ?? '';

/** Номер этапа темы (0 — правила … 4 — эндшпиль) или null, если этап неизвестен. */
export function stageOf(topic: Topic): number | null {
  return STAGES.find((s) => s.key === stageKey(topic))?.n ?? null;
}

/** Название этапа по номеру. */
export function stageName(n: number): string {
  return STAGES.find((s) => s.n === n)?.name ?? '';
}

/** Подпись уровней круга, например «У0–У2»; для круга вне таблицы — пусто. */
export function circleLevels(game: GameId, n: number): string {
  return CIRCLES[game][n - 1]?.levels ?? '';
}

const GAMES: readonly GameId[] = ['chess', 'russian', 'international'];
const ID_RE = /^([a-z]+)\.c([1-9]\d*)\.s(\d)$/;

export interface ExamRef {
  readonly game: GameId;
  readonly circle: number;
  readonly stage: number;
}

/** id экзамена: «chess.c1.s0» — шахматы, круг 1, этап 0. */
export function examId(game: GameId, circle: number, stage: number): string {
  return `${game}.c${circle}.s${stage}`;
}

export function parseExamId(id: string): ExamRef | null {
  const m = ID_RE.exec(id);
  const game = GAMES.find((g) => g === m?.[1]);
  if (!m || !game) return null;
  return { game, circle: Number(m[2]), stage: Number(m[3]) };
}
