import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, dayKey, getClockOffset, now, setClockOffset } from '../../../src/progress/clock';

const KEY = 'academy.clockOffsetDays';

describe('clock', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 10, 15, 30));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('dayKey даёт локальную дату с нулями', () => {
    expect(dayKey(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('addDays переходит через месяц и год', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-10', 0)).toBe('2026-03-10');
  });

  it('addDays отвергает неверный день', () => {
    expect(() => addDays('10.03.2026', 1)).toThrow(Error);
  });

  it('без сдвига now() — часы устройства', () => {
    expect(getClockOffset()).toBe(0);
    expect(now().getTime()).toBe(new Date(2026, 2, 10, 15, 30).getTime());
  });

  it('сдвиг в днях переносит now() на целые дни и хранится в localStorage', () => {
    setClockOffset(3);
    expect(localStorage.getItem(KEY)).toBe('3');
    expect(getClockOffset()).toBe(3);
    expect(now()).toEqual(new Date(2026, 2, 13, 15, 30));
    setClockOffset(-2);
    expect(dayKey(now())).toBe('2026-03-08');
  });

  it('сдвиг 0 убирает запись', () => {
    setClockOffset(2);
    setClockOffset(0);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(getClockOffset()).toBe(0);
  });

  it('мусор в localStorage считается нулём', () => {
    localStorage.setItem(KEY, 'abc');
    expect(getClockOffset()).toBe(0);
    localStorage.setItem(KEY, '1.5');
    expect(getClockOffset()).toBe(0);
  });

  it('setClockOffset принимает только целые дни', () => {
    expect(() => setClockOffset(1.5)).toThrow(Error);
    expect(() => setClockOffset(Number.NaN)).toThrow(Error);
  });

  it('работает без localStorage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(getClockOffset()).toBe(0);
    expect(() => setClockOffset(2)).not.toThrow();
    expect(now().getTime()).toBe(new Date(2026, 2, 10, 15, 30).getTime());
  });

  it('работает, если localStorage бросает', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('нет доступа');
      },
      setItem: () => {
        throw new Error('нет доступа');
      },
      removeItem: () => {
        throw new Error('нет доступа');
      },
    });
    expect(getClockOffset()).toBe(0);
    expect(() => setClockOffset(1)).not.toThrow();
  });
});
