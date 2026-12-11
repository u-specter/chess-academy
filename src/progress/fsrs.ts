/** Обёртка над ts-fsrs 5.4.2: хранимая карточка (ms) ↔ Card (Date), оценка по итогу задачи. */
import { createEmptyCard, fsrs, generatorParameters, Rating as FsrsRating, type Card, type Grade } from 'ts-fsrs';
import { addDays, dayKey, dayStart } from './clock';
import type { Outcome, StoredFsrsCard } from './types';

const MS_PER_DAY = 86_400_000;

// В 5.4.2 работает только snake_case-ключ (research/09 §1): без коротких шагов доучивания.
const scheduler = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: false }));

const GRADE: Readonly<Record<Outcome, Grade>> = {
  clean: FsrsRating.Good,
  hinted: FsrsRating.Hard,
  failed: FsrsRating.Again,
};

/** Локальная полночь следующего дня. */
export function startOfNextDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
}

export function toStored(card: Card): StoredFsrsCard {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.getTime() : null,
  };
}

export function fromStored(card: StoredFsrsCard): Card {
  const { last_review, due, ...rest } = card;
  const base: Card = { ...rest, due: new Date(due) };
  return last_review === null ? base : { ...base, last_review: new Date(last_review) };
}

export function newFsrsCard(now: Date): StoredFsrsCard {
  return toStored(createEmptyCard(now));
}

/** Час, к которому привязан срок: полдень даёт запас ±12 ч при смене часового пояса и переходе на летнее время. */
const DUE_HOUR = 12;

/** Момент → «местное время, записанное как UTC»: ts-fsrs считает дни по UTC-суткам. */
function toWallClock(ms: number): number {
  return ms - new Date(ms).getTimezoneOffset() * 60_000;
}

function toSchedulerCard(card: StoredFsrsCard): Card {
  const shifted: StoredFsrsCard = {
    ...card,
    due: toWallClock(card.due),
    last_review: card.last_review === null ? null : toWallClock(card.last_review),
  };
  return fromStored(shifted);
}

/** Срок — местный полдень через max(1, round(интервал / сутки)) календарных дней. */
function calendarDue(intervalMs: number, now: Date): number {
  const days = Math.max(1, Math.round(intervalMs / MS_PER_DAY));
  const day = dayStart(addDays(dayKey(now), days));
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), DUE_HOUR).getTime();
}

/** Оценка FSRS по местным дням; хранятся настоящие моменты, срок — полдень, не раньше завтрашнего дня. */
export function reviewFsrs(card: StoredFsrsCard, outcome: Outcome, now: Date): StoredFsrsCard {
  const wallNow = toWallClock(now.getTime());
  const next = toStored(scheduler.next(toSchedulerCard(card), new Date(wallNow), GRADE[outcome]).card);
  const shift = wallNow - now.getTime();
  return {
    ...next,
    due: calendarDue(next.due - wallNow, now),
    last_review: next.last_review === null ? null : next.last_review - shift,
  };
}
