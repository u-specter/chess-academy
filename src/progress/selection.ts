/** Подбор новых задач: ближайшие к целевому рейтингу, без повторов, мотивы чередуются. */
import type { Puzzle } from '../puzzles/types';

const DEFAULT_OFFSET = -300;

/** Сравнение id без учёта локали — порядок одинаков на любом устройстве. */
export const compareIds = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function countMotifs(puzzles: readonly Puzzle[]): Map<string, number> {
  return puzzles.reduce((m, p) => new Map(m).set(p.motif, (m.get(p.motif) ?? 0) + 1), new Map<string, number>());
}

/** Сколько задач из набора можно выстроить без одинаковых мотивов подряд, если первой не может быть `forbidden`. */
function maxChain(counts: ReadonlyMap<string, number>, total: number, forbidden: string | null): number {
  const forbiddenCount = forbidden === null ? 0 : (counts.get(forbidden) ?? 0);
  if (forbiddenCount > total - forbiddenCount) return 2 * (total - forbiddenCount);
  const top = Math.max(0, ...counts.values());
  return top > total - top + 1 ? 2 * (total - top) + 1 : total;
}

/** Можно ли после выбора `candidate` заполнить остальные `slots` без двух одинаковых мотивов подряд. */
function keepsChainPossible(candidate: Puzzle, rest: readonly Puzzle[], counts: ReadonlyMap<string, number>, slots: number): boolean {
  const restCounts = new Map(counts).set(candidate.motif, (counts.get(candidate.motif) ?? 1) - 1);
  const need = Math.min(slots, rest.length - 1);
  return maxChain(restCounts, rest.length - 1, candidate.motif) >= need;
}

function chooseNext(rest: readonly Puzzle[], last: string | null, slots: number): Puzzle | undefined {
  const counts = countMotifs(rest);
  const differs = rest.filter((p) => p.motif !== last);
  return differs.find((p) => keepsChainPossible(p, rest, counts, slots - 1)) ?? differs[0] ?? rest[0];
}

export function pickNew(
  pool: readonly Puzzle[],
  rating: number,
  seen: ReadonlySet<string>,
  count: number,
  offset = DEFAULT_OFFSET,
): Puzzle[] {
  const target = rating + offset;
  const distance = (p: Puzzle): number => Math.abs(p.rating - target);
  let rest = pool.filter((p) => !seen.has(p.id)).sort((a, b) => distance(a) - distance(b) || compareIds(a.id, b.id));
  const picked: Puzzle[] = [];
  while (picked.length < count && rest.length > 0) {
    const next = chooseNext(rest, picked[picked.length - 1]?.motif ?? null, count - picked.length);
    if (!next) break;
    picked.push(next);
    rest = rest.filter((p) => p !== next);
  }
  return picked;
}
