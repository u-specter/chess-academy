/**
 * Тап по дальнему полю маршрута взятия (ревью M2, находка 2).
 * explainIllegal даёт null для любого поля приземления легального маршрута (первого, промежуточного,
 * конечного), а inputResolve достраивает путь до этого поля, если маршрут до него однозначен.
 */
import { describe, expect, it } from 'vitest';
import { explainIllegal, inputComplete, inputResolve, inputTargets } from '../../../src/draughts';
import type { Position, Variant } from '../../../src/draughts/types';
import { build, canon, key, sq, sqs } from './helpers';

function explain(pos: Position, from: string, to: string) {
  return explainIllegal(pos, sq(pos.variant, from), sq(pos.variant, to));
}
function resolve(pos: Position, from: string, path: readonly string[], to: string): number[] | null {
  const v = pos.variant;
  return inputResolve(pos, sq(v, from), sqs(v, path), sq(v, to));
}

describe('russian: единственный маршрут a1:c3:e5:g7 (FEN W:W29:B25,18,11,1)', () => {
  // Простая a1 бьёт b2, d4, f6 подряд и обязана продолжать (Минспорт 6.1.5.3, 6.1.5.5); с g7 бить нечего.
  const v: Variant = 'russian';
  const pos = build(v, 'white', { w: ['a1'], b: ['b2', 'd4', 'f6', 'b8'] });

  it('предусловие: следующая цель только c3', () => {
    expect(inputTargets(pos, sq(v, 'a1'), [])).toEqual([sq(v, 'c3')]);
  });
  it.each(['c3', 'e5', 'g7'])('a1 → %s лежит на маршруте — не ошибка (null)', (to) => {
    expect(explain(pos, 'a1', to)).toBeNull();
  });
  it("поле вне маршрута — 'must-capture' (Минспорт 6.1.5.3)", () => {
    expect(explain(pos, 'a1', 'b2')).toBe('must-capture');
    expect(explain(pos, 'a1', 'h8')).toBe('must-capture');
  });
  it('тап по g7 достраивает весь путь, и ход завершается', () => {
    const path = resolve(pos, 'a1', [], 'g7');
    expect(path).toEqual(sqs(v, ['c3', 'e5', 'g7']));
    const m = inputComplete(pos, sq(v, 'a1'), path!);
    expect(m && canon(m)).toBe(key(v, 'a1', 'g7', ['b2', 'd4', 'f6']));
  });
  it('тап по промежуточному e5 — путь до e5, ход ещё не закончен', () => {
    const path = resolve(pos, 'a1', [], 'e5');
    expect(path).toEqual(sqs(v, ['c3', 'e5']));
    expect(inputComplete(pos, sq(v, 'a1'), path!)).toBeNull();
  });
  it('достраивание от уже выбранного c3; поле вне маршрута — null', () => {
    expect(resolve(pos, 'a1', ['c3'], 'g7')).toEqual(sqs(v, ['c3', 'e5', 'g7']));
    expect(resolve(pos, 'a1', [], 'b2')).toBeNull();
    expect(resolve(pos, 'a1', ['c3'], 'c3')).toBeNull();
  });
});

describe('russian e2 (05 §3.2): поле — и первая цель, и конец другого маршрута', () => {
  // Маршруты (rules.test.ts, input.test.ts): a5:c3:e1:g3:e5:(a1|b2|c3) и a5:c3:e5:g3:e1:c3.
  const v: Variant = 'russian';
  const pos = build(v, 'black', { b: ['a5'], w: ['b4', 'd2', 'f2', 'f4', 'd4'] });

  it('c3 — ближайшая цель: путь [c3], ход не завершён', () => {
    expect(resolve(pos, 'a5', [], 'c3')).toEqual(sqs(v, ['c3']));
    expect(inputComplete(pos, sq(v, 'a5'), sqs(v, ['c3']))).toBeNull();
  });
  it('a1 — конец единственного маршрута: путь достроен целиком (6.1.5.15: дамка с e1)', () => {
    const path = resolve(pos, 'a5', [], 'a1');
    expect(path).toEqual(sqs(v, ['c3', 'e1', 'g3', 'e5', 'a1']));
    expect(inputComplete(pos, sq(v, 'a5'), path!)?.promotes).toBe(true);
  });
  it('g3 и e1 достижимы двумя разными путями — неоднозначно, null; но это не ошибка', () => {
    expect(resolve(pos, 'a5', [], 'g3')).toBeNull();
    expect(resolve(pos, 'a5', [], 'e1')).toBeNull();
    expect(explain(pos, 'a5', 'g3')).toBeNull();
    expect(explain(pos, 'a5', 'a1')).toBeNull();
  });
  it('после c3, e5 тап по c3 — второй проход через c3 (6.1.5.9)', () => {
    expect(resolve(pos, 'a5', ['c3', 'e5'], 'c3')).toEqual(sqs(v, ['c3', 'e5', 'g3', 'e1', 'c3']));
  });
  it('после c3, e5 тап по a1 — a1 только на другой ветке: достроить нельзя, хотя explainIllegal = null', () => {
    expect(resolve(pos, 'a5', ['c3', 'e5'], 'a1')).toBeNull();
    expect(explain(pos, 'a5', 'a1')).toBeNull();
  });
});

describe("international: большинство (FMJD 4.13) — поле меньшего взятия остаётся 'majority'", () => {
  const pos = build('international', 'white', { w: ['e3'], b: ['d4', 'f4', 'f6'] });
  it('e3 → e7 (конец единственного легального взятия) — null и достраивается', () => {
    expect(explain(pos, 'e3', 'e7')).toBeNull();
    expect(resolve(pos, 'e3', [], 'e7')).toEqual(sqs('international', ['g5', 'e7']));
  });
  it("e3 → c5 — 'majority', достроить нельзя", () => {
    expect(explain(pos, 'e3', 'c5')).toBe('majority');
    expect(resolve(pos, 'e3', [], 'c5')).toBeNull();
  });
});
