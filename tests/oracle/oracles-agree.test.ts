// @vitest-environment node
// Проверка самого стенда: оракулы сравниваются ДРУГ С ДРУГОМ, без нашего ядра (research/05 §3.3, §7.2).
import { describe, expect, it } from 'vitest';
import type { Position, Variant } from '../../src/draughts/types';
import { canonList } from './canon';
import { compareEngines, formatResult } from './compare';
import { damka } from './damka';
import { perft } from './engine';
import { kato, katoPromotionMismatches } from './kato';
import { E1_INTERNATIONAL, KNOWN_POSITIONS } from './known-positions';
import { fromNarabeState, narabe, narabePaths } from './narabe';
import { FUZZ_SEEDS, PERFT_DEPTH, fuzzCount, fuzzTimeout, oraclesFor } from './oracles';
import { applyCanon, fromAlgebraic, fromNumericFen, harnessFen, harnessStart } from './position';
import { randomPositions } from './random-position';

const PAIRS: readonly (readonly [Variant, typeof narabe, typeof kato])[] = [
  ['russian', narabe, damka],
  ['international', narabe, kato],
];

function load(variant: Variant, text: string, numeric = false): Position {
  return numeric ? fromNumericFen(variant, text) : fromAlgebraic(variant, text);
}

describe('оракулы: перевод нумерации на известных позициях (research/05 §3.2)', () => {
  for (const kp of KNOWN_POSITIONS) {
    for (const oracle of oraclesFor(kp.variant)) {
      it(`${kp.variant} ${kp.id} — ${oracle.name} (${kp.rule})`, () => {
        const pos = load(kp.variant, kp.text, kp.numeric);
        expect(canonList(oracle.moves(pos))).toEqual([...kp.expected].sort());
      });
    }
  }

  for (const oracle of oraclesFor('international')) {
    // 05 §3.2 e1, 10×10: 5 ходов по 3 фигуры, d4 (32) не берётся — взятые снимаются в конце (FMJD 4.11)
    it(`international e1 — ${oracle.name} (FMJD 4.8, 4.11)`, () => {
      const moves = oracle.moves(fromAlgebraic('international', E1_INTERNATIONAL.text));
      expect(moves).toHaveLength(E1_INTERNATIONAL.moves);
      for (const m of moves) {
        expect(m.captured).toHaveLength(E1_INTERNATIONAL.capturedEach);
        expect(m.captured).not.toContain(32);
      }
    });
  }
});

describe('оракулы: первые ходы из начальной позиции (research/05 §4.4)', () => {
  // 8×8: c3-d4 = 22-18 (lidraughts, 05 §4.4); белые на 21–32 (Минспорт 6.1.6)
  const RU = ['21-17', '22-17', '22-18', '23-18', '23-19', '24-19', '24-20'];
  // 10×10: первые ходы 31-26 … 35-30 (Kato, scaladraughts, 05 §4.4; FMJD 2.8)
  const INT = ['31-26', '31-27', '32-27', '32-28', '33-28', '33-29', '34-29', '34-30', '35-30'];
  for (const [variant, expected] of [['russian', RU], ['international', INT]] as const) {
    for (const oracle of oraclesFor(variant)) {
      it(`${variant} — ${oracle.name}`, () => {
        expect(canonList(oracle.moves(harnessStart(variant)))).toEqual([...expected].sort());
      });
    }
  }
});

describe('оракулы согласны друг с другом на случайных позициях', () => {
  const count = fuzzCount();
  for (const [variant, a, b] of PAIRS) {
    for (const seed of FUZZ_SEEDS) {
      it(`${variant}: ${a.name} = ${b.name}, сид ${seed}, ${count} позиций`, { timeout: fuzzTimeout() }, () => {
        const result = compareEngines(a, b, randomPositions(variant, seed, count));
        expect(result.mismatchCount, formatResult(result)).toBe(0);
      });
    }
  }

  // Защита от «пустого» фаззинга: доля позиций со взятием/многократным взятием близка к 05 §3.3
  // (8×8: 62% / 16%; 10×10: 70% / 34%), есть превращения во время взятия. Пороги взяты с запасом.
  for (const variant of ['russian', 'international'] as const) {
    it(`${variant}: случайные позиции покрывают взятия и превращения`, { timeout: fuzzTimeout() }, () => {
      const lists = randomPositions(variant, FUZZ_SEEDS[0]!, count).map((p) => narabe.moves(p));
      const share = (pred: (ms: (typeof lists)[number]) => boolean) => lists.filter(pred).length / lists.length;
      expect(share((ms) => ms.some((m) => m.captured.length > 0))).toBeGreaterThan(0.4);
      expect(share((ms) => ms.some((m) => m.captured.length > 1))).toBeGreaterThan(0.08);
      expect(share((ms) => ms.some((m) => m.promotes && m.captured.length > 0))).toBeGreaterThan(0.02);
    });
  }

  // applyCanon (применение хода стендом, на нём стоит perft оракулов) = итог хода в самом narabe.
  for (const variant of ['russian', 'international'] as const) {
    it(`${variant}: applyCanon = позиция narabe после хода, все сиды`, { timeout: fuzzTimeout() }, () => {
      const bad: string[] = [];
      for (const seed of FUZZ_SEEDS) {
        for (const pos of randomPositions(variant, seed, count)) {
          const next = pos.turn === 'white' ? 'black' : 'white';
          for (const m of narabePaths(pos)) {
            const exp = harnessFen(fromNarabeState(variant, m.final, next));
            const got = harnessFen(applyCanon(pos, m));
            if (exp !== got) bad.push(`FEN ${harnessFen(pos)} ${m.from}→${m.to}: narabe ${exp}, стенд ${got}`);
          }
        }
      }
      expect(bad.slice(0, 5)).toEqual([]);
    });
  }

  it('Kato: флаг promotion совпадает с доской после хода (сид 1007)', { timeout: fuzzTimeout() }, () => {
    const bad = randomPositions('international', 1007, count).flatMap(katoPromotionMismatches);
    expect(bad).toEqual([]);
  });
});

describe('оракулы: perft из начальной позиции', () => {
  // Контроль: замороженные значения damka (src/engine/perft.test.ts, коммит ed824bf):
  // 1, 7, 49, 302, 1469 для глубин 0…4 («Computed here and confirmed by the reference generator»).
  const DAMKA_FROZEN = [1, 7, 49, 302, 1469];

  it('russian: narabe = damka = замороженные значения damka', { timeout: fuzzTimeout() }, () => {
    const start = harnessStart('russian');
    const depths = Array.from({ length: PERFT_DEPTH.russian + 1 }, (_, d) => d);
    expect(depths.map((d) => perft(damka, start, d))).toEqual(DAMKA_FROZEN);
    expect(depths.map((d) => perft(narabe, start, d))).toEqual(DAMKA_FROZEN);
  });

  it('international: narabe = Kato', { timeout: fuzzTimeout() }, () => {
    const start = harnessStart('international');
    const depths = Array.from({ length: PERFT_DEPTH.international + 1 }, (_, d) => d);
    expect(depths.map((d) => perft(narabe, start, d))).toEqual(depths.map((d) => perft(kato, start, d)));
  });

  // Позиции-фикстуры damka (src/engine/perft.test.ts): середина игры, дамки, тактика — глубина 3.
  const FIXTURES = {
    midgame: 'W:Wa1,c1,e1,b2,f2,a3,c3,e3,g3,d4,h4:Bb6,d6,f6,h6,a7,c7,e7,b8,f8,h8,e5',
    kings: 'W:WKd4,Kg1,a3:BKh8,b6,c7',
    tactics: 'B:Wc3,e3,g3,d4,f4,b2,Kh2:Bd6,f6,c5,e5,g5,b6,Kb8',
  };
  for (const [name, text] of Object.entries(FIXTURES)) {
    it(`russian ${name}: perft(3) narabe = damka`, { timeout: fuzzTimeout() }, () => {
      const pos = fromAlgebraic('russian', text);
      expect(perft(narabe, pos, 3)).toBe(perft(damka, pos, 3));
    });
  }
});
