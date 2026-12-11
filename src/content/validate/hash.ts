/// <reference types="node" />
/**
 * Хеш шага урока для проверки свежести отчёта (CONTRACT «Свежесть»).
 * В хеш входят только поля, которые проверяет машина: position, expected, mistakes (move, reply),
 * claims, marks. Правка текста шага хеш не меняет и перепроверки движком не требует.
 */
import { createHash } from 'node:crypto';
import type { LessonStep } from '../types';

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
function machineFields(step: LessonStep): unknown {
  return {
    position: { format: step.position.format, value: step.position.value },
    expected: step.expected.map((e) => ({ line: e.line, acceptAnyMate: e.acceptAnyMate })),
    mistakes: step.mistakes.map((m) => ({ move: m.move, reply: m.reply })),
    claims: step.claims,
    marks: step.marks,
  };
}

/** sha256 (hex) канонического JSON проверяемых полей шага. */
export function stepHash(step: LessonStep): string {
  return createHash('sha256').update(canonicalJson(machineFields(step))).digest('hex');
}
