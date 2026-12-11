// Сравнение движков на наборе позиций с читаемым отчётом о расхождениях.
import type { Position, Variant } from '../../src/draughts/types';
import { canonList, diffLists } from './canon';
import type { MoveEngine } from './engine';
import { algOf } from './geometry';
import { harnessFen } from './position';

export interface Mismatch {
  readonly fen: string;
  readonly report: string;
}

/** Сколько расхождений собирать подробно, прежде чем остановиться. */
export const MAX_REPORTED = 5;

/** Ключ хода с полями в буквенной записи — для глаза человека. */
function readable(variant: Variant, line: string): string {
  const alg = line.replace(/\d+/g, (d) => algOf(variant, Number(d)));
  return `${line}  (${alg})`;
}

function safeList(engine: MoveEngine, pos: Position): string[] | Error {
  try {
    return canonList(engine.moves(pos));
  } catch (e) {
    return e instanceof Error ? e : new Error(String(e));
  }
}

function describe(pos: Position, refName: string, candName: string, exp: string[] | Error, got: string[] | Error): string {
  const fen = harnessFen(pos);
  const head = `FEN ${fen} (${pos.variant}, ход ${pos.turn === 'white' ? 'белых' : 'чёрных'})`;
  if (exp instanceof Error) return `${head}\n  ${refName} упал: ${exp.message}`;
  if (got instanceof Error) return `${head}\n  ${candName} упал: ${got.message}`;
  const { missing, extra } = diffLists(exp, got);
  const fmt = (xs: readonly string[]) => xs.map((x) => `\n      ${readable(pos.variant, x)}`).join('');
  return [
    head,
    `  ${refName}: ${exp.length} ходов; ${candName}: ${got.length} ходов`,
    `  нет у ${candName}:${fmt(missing) || ' —'}`,
    `  лишние у ${candName}:${fmt(extra) || ' —'}`,
  ].join('\n');
}

export interface CompareResult {
  readonly checked: number;
  readonly mismatchCount: number;
  readonly mismatches: readonly Mismatch[];
}

/** Сравнивает ходы `candidate` с эталоном `reference`; собирает до MAX_REPORTED подробных отчётов. */
export function compareEngines(
  reference: MoveEngine,
  candidate: MoveEngine,
  positions: readonly Position[],
): CompareResult {
  const mismatches: Mismatch[] = [];
  let mismatchCount = 0;
  for (const pos of positions) {
    const exp = safeList(reference, pos);
    const got = safeList(candidate, pos);
    const same = !(exp instanceof Error) && !(got instanceof Error) && exp.join(' ') === got.join(' ');
    if (same) continue;
    mismatchCount++;
    if (mismatches.length < MAX_REPORTED) {
      mismatches.push({ fen: harnessFen(pos), report: describe(pos, reference.name, candidate.name, exp, got) });
    }
  }
  return { checked: positions.length, mismatchCount, mismatches };
}

/** Текст для сообщения об ошибке теста. */
export function formatResult(result: CompareResult): string {
  if (result.mismatchCount === 0) return `совпало ${result.checked}/${result.checked}`;
  const body = result.mismatches.map((m) => m.report).join('\n\n');
  return `расхождений ${result.mismatchCount} из ${result.checked}; первые ${result.mismatches.length}:\n\n${body}`;
}
