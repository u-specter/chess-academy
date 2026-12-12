/// <reference types="node" />
/**
 * Хеши для проверки свежести отчёта (CONTRACT «Свежесть»).
 * - Шаг: только поля, которые проверяет машина (position, expected, mistakes move/reply, claims, marks)
 *   и игра урока. Правка текста шага хеш не меняет и перепроверки движком не требует.
 * - Входы урока: то, от чего зависят V1/V5 вне шагов: игра, тема, источники, provenanceId и статус урока,
 *   журнал происхождения целиком, упомянутые карточки источников, тема урока и существование её requires.
 */
import { createHash } from 'node:crypto';
import type { GameId } from '../../puzzles/types';
import type { Lesson, LessonStep, Provenance, Source, Topic } from '../types';
import { referencedSourceIds } from './license';

function canonical(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(canonical);
  if (typeof x !== 'object' || x === null) return x;
  const entries = Object.entries(x as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => [k, canonical(v)] as const);
  return Object.fromEntries(entries);
}

/** JSON с ключами по алфавиту на всех уровнях; ключи со значением undefined опускаются. */
export function canonicalJson(x: unknown): string {
  return JSON.stringify(canonical(x));
}

/** Только проверяемые машиной поля шага — явный белый список. */
function machineFields(step: LessonStep, game: GameId): unknown {
  return {
    game,
    position: { format: step.position.format, value: step.position.value },
    expected: step.expected.map((e) => ({ line: e.line, acceptAnyMate: e.acceptAnyMate })),
    mistakes: step.mistakes.map((m) => ({ move: m.move, reply: m.reply })),
    claims: step.claims,
    marks: step.marks,
  };
}

const sha256 = (x: unknown): string => createHash('sha256').update(canonicalJson(x)).digest('hex');

/** sha256 (hex) канонического JSON проверяемых полей шага и игры урока. */
export function stepHash(step: LessonStep, game: GameId): string {
  return sha256(machineFields(step, game));
}

/** Данные вне файла урока, от которых зависят V1 и V5. */
export interface LessonInputs {
  readonly topics: readonly Topic[];
  readonly sources: readonly Source[];
  /** Журналы по id ('prov.<lessonId>'). */
  readonly provenance: ReadonlyMap<string, Provenance>;
}

function topicFields(lesson: Lesson, topics: readonly Topic[]): unknown {
  const topic = topics.find((t) => t.id === lesson.topic) ?? null;
  const known = new Set(topics.map((t) => t.id));
  const requires = (topic?.requires ?? []).map((id) => ({ id, exists: known.has(id) }));
  return { topic, requires };
}

/** sha256 входов урока: при их правке нужна перепроверка V1/V5, даже если шаги не менялись. */
export function lessonHash(lesson: Lesson, inputs: LessonInputs): string {
  const prov = inputs.provenance.get(lesson.provenanceId);
  const cards = referencedSourceIds(lesson, prov).map((id) => ({ id, card: inputs.sources.find((s) => s.id === id) ?? null }));
  return sha256({
    lesson: { game: lesson.game, topic: lesson.topic, sources: lesson.sources, provenanceId: lesson.provenanceId, status: lesson.status },
    provenance: prov ?? null,
    cards,
    topic: topicFields(lesson, inputs.topics),
  });
}
