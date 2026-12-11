// Реестр оракулов и параметры фаззинга (research/05 §3.3, §7.2).
import type { Variant } from '../../src/draughts/types';
import { damka } from './damka';
import type { MoveEngine } from './engine';
import { kato } from './kato';
import { narabe } from './narabe';

export const ORACLES: readonly MoveEngine[] = [narabe, kato, damka];

export function oraclesFor(variant: Variant): MoveEngine[] {
  return ORACLES.filter((o) => o.variants.includes(variant));
}

export const VARIANTS: readonly Variant[] = ['russian', 'international'];

/** Сиды как в итоговом прогоне исследования (research/05 §3.3). */
export const FUZZ_SEEDS: readonly number[] = [1007, 2007, 3007];

const DEFAULT_COUNT = 400;
const FULL_COUNT = 4000;

/** FUZZ_FULL=1 — 4000 позиций на сид (как в исследовании), иначе 400. */
export function fuzzCount(): number {
  return process.env.FUZZ_FULL === '1' ? FULL_COUNT : DEFAULT_COUNT;
}

/** Глубины perft от начальной позиции. */
export const PERFT_DEPTH: Readonly<Record<Variant, number>> = { russian: 4, international: 3 };

/** Таймаут одного теста фаззинга, мс: полный прогон заметно дольше. */
export function fuzzTimeout(): number {
  return process.env.FUZZ_FULL === '1' ? 600_000 : 60_000;
}
