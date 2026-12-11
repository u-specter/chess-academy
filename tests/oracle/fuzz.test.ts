// @vitest-environment node
// Дифференциальный фаззинг нашего ядра против оракулов (research/05 §3.3, §7.2 п. 3–4).
// По умолчанию 3 сида × 400 позиций на вариант; FUZZ_FULL=1 — 3 × 4000, как в исследовании.
import { describe, expect, it } from 'vitest';
import type { Variant } from '../../src/draughts/types';
import { canonList, diffLists } from './canon';
import { compareEngines, formatResult } from './compare';
import type { CoreMove } from './core-engine';
import { contractViolations, coreApi, coreEngine } from './core-engine';
import type { MoveEngine } from './engine';
import { perft } from './engine';
import { narabePaths, fromNarabeState } from './narabe';
import { FUZZ_SEEDS, PERFT_DEPTH, VARIANTS, fuzzCount, fuzzTimeout, oraclesFor } from './oracles';
import { harnessFen, harnessStart } from './position';
import { randomPositions } from './random-position';

const MAX_REPORTED = 5;

function ours(): MoveEngine<CoreMove> {
  return coreEngine(coreApi());
}

/** Позиция после каждого нашего хода = итог того же хода в narabe (в т.ч. дамка/простая, снятые фигуры). */
function applyMismatches(engine: MoveEngine<CoreMove>, variant: Variant, seed: number, count: number): string[] {
  const out: string[] = [];
  for (const pos of randomPositions(variant, seed, count)) {
    const finals = new Map(narabePaths(pos).map((m) => [canonList([m])[0]!, m.final]));
    const next = pos.turn === 'white' ? 'black' : 'white';
    for (const m of engine.moves(pos)) {
      const final = finals.get(canonList([m])[0]!);
      if (!final) continue; // расхождение в наборе ходов ловит основной тест
      const exp = harnessFen(fromNarabeState(variant, final, next));
      const got = harnessFen(engine.apply(pos, m));
      if (exp !== got) out.push(`FEN ${harnessFen(pos)} ход ${m.key}: ждали ${exp}, получили ${got}`);
      if (out.length >= MAX_REPORTED) return out;
    }
  }
  return out;
}

describe('наше ядро против оракулов', () => {
  const count = fuzzCount();
  for (const variant of VARIANTS) {
    for (const oracle of oraclesFor(variant)) {
      for (const seed of FUZZ_SEEDS) {
        it(`${variant}: ${oracle.name}, сид ${seed}, ${count} позиций`, { timeout: fuzzTimeout() }, () => {
          const result = compareEngines(oracle, ours(), randomPositions(variant, seed, count));
          expect(result.mismatchCount, formatResult(result)).toBe(0);
        });
      }
    }

    it(`${variant}: контракт legalMoves/moveKey (ключи, без дублей)`, { timeout: fuzzTimeout() }, () => {
      const engine = ours();
      const bad = FUZZ_SEEDS.flatMap((seed) => randomPositions(variant, seed, count))
        .flatMap((pos) => contractViolations(engine.moves(pos)).map((v) => `FEN ${harnessFen(pos)}: ${v}`))
        .slice(0, MAX_REPORTED);
      expect(bad).toEqual([]);
    });

    it(`${variant}: applyMove = позиция narabe после хода`, { timeout: fuzzTimeout() }, () => {
      expect(applyMismatches(ours(), variant, FUZZ_SEEDS[0]!, count)).toEqual([]);
    });
  }
});

describe('perft нашего ядра = perft оракулов', () => {
  for (const variant of VARIANTS) {
    it(`${variant}: глубины 1…${PERFT_DEPTH[variant]}`, { timeout: fuzzTimeout() }, () => {
      const api = coreApi();
      const start = api.startPosition(variant);
      // Начальная позиция ядра должна совпасть с начальной позицией стенда (FMJD 2.8, Минспорт 6.1.6).
      expect(harnessFen(start)).toBe(harnessFen(harnessStart(variant)));
      const depths = Array.from({ length: PERFT_DEPTH[variant] }, (_, i) => i + 1);
      const engine = coreEngine(api);
      for (const oracle of oraclesFor(variant)) {
        const exp = depths.map((d) => perft(oracle, harnessStart(variant), d));
        expect(depths.map((d) => perft(engine, start, d)), oracle.name).toEqual(exp);
      }
    });

    it(`${variant}: ходы из начальной позиции`, () => {
      const api = coreApi();
      const [oracle] = oraclesFor(variant);
      const exp = canonList(oracle!.moves(harnessStart(variant)));
      const got = canonList(coreEngine(api).moves(api.startPosition(variant)));
      expect(diffLists(exp, got)).toEqual({ missing: [], extra: [] });
    });
  }
});
