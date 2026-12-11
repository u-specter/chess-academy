import { describe, expect, it } from 'vitest';
import { newFsrsCard, reviewFsrs, startOfNextDay } from '../../../src/progress/fsrs';
import type { Outcome, StoredFsrsCard } from '../../../src/progress/types';

const at = (d: number, h: number, m = 0) => new Date(2026, 4, d, h, m);
const OUTCOMES: readonly Outcome[] = ['failed', 'hinted', 'clean'];

function expectNotBeforeTomorrow(card: StoredFsrsCard, reviewedAt: Date) {
  expect(card.due).toBeGreaterThanOrEqual(startOfNextDay(reviewedAt).getTime());
}

describe('FSRS', () => {
  it('новая карточка: срок — сейчас, состояние New, без повторений', () => {
    const t = at(1, 12);
    const c = newFsrsCard(t);
    expect(c.due).toBe(t.getTime());
    expect(c.reps).toBe(0);
    expect(c.state).toBe(0);
    expect(c.last_review).toBeNull();
  });

  it('startOfNextDay — локальная полночь следующего дня', () => {
    expect(startOfNextDay(at(1, 23, 59))).toEqual(new Date(2026, 4, 2, 0, 0));
    expect(startOfNextDay(at(31, 0, 1))).toEqual(new Date(2026, 5, 1, 0, 0));
  });

  it('Again на новой карточке → не раньше завтра, даже в 23:59', () => {
    for (const t of [at(1, 0, 1), at(1, 12), at(1, 23, 59)]) {
      const c = reviewFsrs(newFsrsCard(t), 'failed', t);
      expectNotBeforeTomorrow(c, t);
      expect(c.reps).toBe(1);
      expect(c.last_review).toBe(t.getTime());
    }
  });

  it('любая оценка из любого состояния → не раньше следующего дня', () => {
    for (const first of OUTCOMES) {
      for (const second of OUTCOMES) {
        for (const lateHours of [0, 30, 24 * 20]) {
          const t1 = at(1, 21);
          const c1 = reviewFsrs(newFsrsCard(t1), first, t1);
          const t2 = new Date(c1.due + lateHours * 3600_000);
          const c2 = reviewFsrs(c1, second, t2);
          expectNotBeforeTomorrow(c2, t2);
          const t3 = new Date(c2.due);
          const c3 = reviewFsrs(c2, 'failed', t3);
          expectNotBeforeTomorrow(c3, t3);
        }
      }
    }
  });

  it('повтор в тот же день (раньше срока) тоже не даёт срок сегодня', () => {
    const t1 = at(1, 9);
    const c1 = reviewFsrs(newFsrsCard(t1), 'clean', t1);
    const t2 = at(1, 23, 50);
    expectNotBeforeTomorrow(reviewFsrs(c1, 'failed', t2), t2);
    expectNotBeforeTomorrow(reviewFsrs(c1, 'clean', t2), t2);
  });

  it('Good даёт интервал не меньше Hard, Hard — не меньше Again', () => {
    const t = at(1, 12);
    const again = reviewFsrs(newFsrsCard(t), 'failed', t);
    const hard = reviewFsrs(newFsrsCard(t), 'hinted', t);
    const good = reviewFsrs(newFsrsCard(t), 'clean', t);
    expect(hard.due).toBeGreaterThanOrEqual(again.due);
    expect(good.due).toBeGreaterThanOrEqual(hard.due);
  });

  it('Again на повторяемой карточке считается провалом (lapses растёт)', () => {
    const t1 = at(1, 12);
    const c1 = reviewFsrs(newFsrsCard(t1), 'clean', t1);
    const t2 = new Date(c1.due);
    const c2 = reviewFsrs(c1, 'failed', t2);
    expect(c2.lapses).toBe(1);
  });

  it('не изменяет вход и возвращает данные, пригодные для JSON', () => {
    const t = at(1, 12);
    const input = Object.freeze(newFsrsCard(t));
    const snapshot = { ...input };
    const out = reviewFsrs(input, 'failed', t);
    expect(input).toEqual(snapshot);
    expect(out).not.toBe(input);
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
    expect(typeof out.due).toBe('number');
  });
});
