/** Обёртка над ts-fsrs 5.4.2: хранимая карточка (ms) ↔ Card (Date), оценка по итогу задачи. */
import { createEmptyCard, fsrs, generatorParameters, Rating as FsrsRating, type Card, type Grade } from 'ts-fsrs';
import type { Outcome, StoredFsrsCard } from './types';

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

/** Оценка FSRS; срок никогда не раньше начала следующего локального дня. */
export function reviewFsrs(card: StoredFsrsCard, outcome: Outcome, now: Date): StoredFsrsCard {
  const next = toStored(scheduler.next(fromStored(card), now, GRADE[outcome]).card);
  const earliest = startOfNextDay(now).getTime();
  return next.due >= earliest ? next : { ...next, due: earliest };
}
