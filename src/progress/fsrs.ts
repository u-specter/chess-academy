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

/**
 * Срок FSRS в целых календарных днях: локальная полночь через max(1, round(интервал / сутки)) дней.
 * Так переход на летнее/зимнее время не сдвигает срок на день вперёд или назад.
 */
function calendarDue(due: number, now: Date): number {
  const days = Math.max(1, Math.round((due - now.getTime()) / MS_PER_DAY));
  return dayStart(addDays(dayKey(now), days)).getTime();
}

/** Оценка FSRS; срок — полночь, не раньше начала следующего локального дня. */
export function reviewFsrs(card: StoredFsrsCard, outcome: Outcome, now: Date): StoredFsrsCard {
  const next = toStored(scheduler.next(fromStored(card), now, GRADE[outcome]).card);
  return { ...next, due: calendarDue(next.due, now) };
}
