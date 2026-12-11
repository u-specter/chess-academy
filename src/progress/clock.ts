/** Служебные часы: часы устройства плюс сдвиг в целых днях (для проверки реванша «завтра»). */
import type { DayKey } from './types';

const OFFSET_KEY = 'academy.clockOffsetDays';
const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** localStorage может отсутствовать (тесты, приватный режим) или бросать при доступе. */
function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' || localStorage === null ? null : localStorage;
  } catch {
    return null;
  }
}

export function getClockOffset(): number {
  try {
    const raw = storage()?.getItem(OFFSET_KEY);
    const days = raw == null ? 0 : Number(raw);
    return Number.isInteger(days) ? days : 0;
  } catch {
    return 0;
  }
}

export function setClockOffset(days: number): void {
  if (!Number.isInteger(days)) throw new Error('Сдвиг часов задаётся целым числом дней.');
  try {
    const s = storage();
    if (days === 0) s?.removeItem(OFFSET_KEY);
    else s?.setItem(OFFSET_KEY, String(days));
  } catch {
    // Хранилище недоступно — сдвиг просто не сохранится.
  }
}

/** Текущее время со служебным сдвигом; сдвиг календарный, чтобы час суток не «уплывал». */
export function now(): Date {
  const real = new Date();
  const offset = getClockOffset();
  if (offset === 0) return real;
  return new Date(
    real.getFullYear(),
    real.getMonth(),
    real.getDate() + offset,
    real.getHours(),
    real.getMinutes(),
    real.getSeconds(),
    real.getMilliseconds(),
  );
}

const pad = (n: number, width = 2): string => String(n).padStart(width, '0');

export function dayKey(d: Date): DayKey {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Локальная полночь дня `day`. */
export function dayStart(day: DayKey): Date {
  const m = DAY_KEY_RE.exec(day);
  if (!m) throw new Error(`Неверная дата «${day}»: ожидался формат ГГГГ-ММ-ДД.`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function addDays(day: DayKey, n: number): DayKey {
  const start = dayStart(day);
  return dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + n));
}
