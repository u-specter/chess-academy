/**
 * Экзамен этапа (веха M6, research/06 §4.4): 10 задач по всем темам этапа вперемешку, без меток и подсказок.
 * Порог — параметр (вопрос Q9 владельцу, пока 8 из 10). Не сдан — пересдача на следующий день.
 * Тот же экзамен — «тест на пропуск»: его можно сдать, не проходя уроки этапа.
 *
 * Задачи берутся из пакетов «Задач» по полю `practice` тем этапа: мотивы и потолок рейтинга темы.
 */
import type { Topic } from '../content/types';
import type { DayKey, ExamRecord } from '../progress/types';
import type { Puzzle } from '../puzzles/types';
import { circleOf, parseExamId, stageOf } from './structure';

export { examId, parseExamId, type ExamRef } from './structure';

export const EXAM_SIZE = 10;
/** Порог сдачи: сколько задач из EXAM_SIZE нужно решить без ошибки. */
export const EXAM_PASS = 8;

/** Темы экзамена: того же этапа и круга, с практикой (без неё задач для темы нет). */
export function examTopics(topics: readonly Topic[], id: string): Topic[] {
  const ref = parseExamId(id);
  if (!ref) return [];
  return topics.filter(
    (t) => t.game === ref.game && t.practice !== undefined && stageOf(t) === ref.stage && circleOf(t) === ref.circle,
  );
}

function fits(topic: Topic, p: Puzzle): boolean {
  const practice = topic.practice;
  if (!practice || p.game !== topic.game || !practice.motifs.includes(p.motif)) return false;
  return practice.ratingMax === undefined || p.rating <= practice.ratingMax;
}

/** Кандидаты темы: сначала нерешённые, затем ближе к рейтингу, затем по id — подбор детерминирован. */
function candidates(topic: Topic, pack: readonly Puzzle[], target: number, seen: ReadonlySet<string>): Puzzle[] {
  const key = (p: Puzzle): [number, number] => [seen.has(p.id) ? 1 : 0, Math.abs(p.rating - target)];
  return pack
    .filter((p) => fits(topic, p))
    .sort((a, b) => {
      const [sa, da] = key(a);
      const [sb, db] = key(b);
      return sa - sb || da - db || a.id.localeCompare(b.id, 'en');
    });
}

/** По одной задаче от каждой темы по кругу, пока не наберётся size или не кончатся задачи. */
function roundRobin(lists: readonly Puzzle[][], size: number): Puzzle[] {
  const taken = new Set<string>();
  const out: Puzzle[] = [];
  const cursors = lists.map(() => 0);
  let progressed = true;
  while (out.length < size && progressed) {
    progressed = false;
    lists.forEach((list, i) => {
      if (out.length >= size) return;
      let c = cursors[i] ?? 0;
      while (c < list.length && taken.has(list[c]!.id)) c += 1;
      const next = list[c];
      cursors[i] = c + 1;
      if (!next) return;
      taken.add(next.id);
      out.push(next);
      progressed = true;
    });
  }
  return out;
}

/** «Вперемешку»: без двух одинаковых мотивов подряд, если это возможно. */
function interleave(items: readonly Puzzle[]): Puzzle[] {
  const rest = [...items];
  const out: Puzzle[] = [];
  while (rest.length) {
    const prev = out[out.length - 1]?.motif;
    const i = Math.max(0, rest.findIndex((p) => p.motif !== prev));
    out.push(...rest.splice(i, 1));
  }
  return out;
}

/** Задачи экзамена около рейтинга ученика (06 §4.6: экзамен — смещение 0). */
export function buildExam(
  topics: readonly Topic[],
  pack: readonly Puzzle[],
  rating: number,
  seen: ReadonlySet<string>,
  size = EXAM_SIZE,
): Puzzle[] {
  const lists = topics.map((t) => candidates(t, pack, rating, seen));
  return interleave(roundRobin(lists, size));
}

export type ExamStatus = 'open' | 'passed' | 'retake';

/** Сдан навсегда; не сдан сегодня — пересдача завтра (сравнение по локальным дням, не по часам). */
export function examStatus(record: ExamRecord | undefined, today: DayKey): ExamStatus {
  if (!record) return 'open';
  if (record.passed) return 'passed';
  return record.day === today ? 'retake' : 'open';
}
