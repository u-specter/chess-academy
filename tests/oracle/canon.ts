// Канонический вид хода для сравнения с оракулами (CONTRACT.md, «Канон сравнения с оракулами»):
// ход = (from, to, множество взятых). Пути с одинаковыми from/to/множеством — один ход.
// Строка хода = moveKey из контракта + «=K», если простая закончила ход дамкой.

/** Ход в каноническом виде, нумерация полей — наша (CONTRACT.md). */
export interface CanonMove {
  readonly from: number;
  readonly to: number;
  readonly captured: readonly number[];
  readonly promotes: boolean;
}

/** `${from}-${to}` для хода, `${from}x${to}[${взятые по возрастанию}]` для взятия. */
export function canonKey(m: Pick<CanonMove, 'from' | 'to' | 'captured'>): string {
  if (m.captured.length === 0) return `${m.from}-${m.to}`;
  const sorted = [...m.captured].sort((a, b) => a - b);
  return `${m.from}x${m.to}[${sorted.join(',')}]`;
}

export function canonLine(key: string, promotes: boolean): string {
  return promotes ? `${key}=K` : key;
}

/** Отсортированный список уникальных строк ходов. */
export function canonList(moves: readonly CanonMove[]): string[] {
  const lines = new Set(moves.map((m) => canonLine(canonKey(m), m.promotes)));
  return [...lines].sort();
}

/** Схлопывает пути с одинаковым ключом и признаком превращения (оракулы отдают каждый путь). */
export function dedupe(moves: readonly CanonMove[]): CanonMove[] {
  const seen = new Map<string, CanonMove>();
  for (const m of moves) {
    const line = canonLine(canonKey(m), m.promotes);
    if (!seen.has(line)) seen.set(line, m);
  }
  return [...seen.values()];
}

export interface ListDiff {
  /** Есть у эталона, нет у проверяемого. */
  readonly missing: readonly string[];
  /** Есть у проверяемого, нет у эталона. */
  readonly extra: readonly string[];
}

export function diffLists(expected: readonly string[], got: readonly string[]): ListDiff {
  const exp = new Set(expected);
  const act = new Set(got);
  return {
    missing: expected.filter((x) => !act.has(x)),
    extra: got.filter((x) => !exp.has(x)),
  };
}
