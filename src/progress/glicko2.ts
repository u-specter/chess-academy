/** Glicko-2 по статье Glickman «Example of the Glicko-2 system» (τ = 0.5). */
import type { Rating } from './types';

export const DEFAULT_RATING: Rating = { rating: 1500, rd: 350, vol: 0.06 };

/** Допустимые границы: RD не больше стартового, волатильность в разумных пределах. Их же проверяет импорт. */
export const RATING_LIMITS = { maxRd: 350, minVol: 1e-4, maxVol: 1 } as const;

export interface GameResult {
  readonly rating: number;
  readonly rd: number;
  readonly score: 0 | 0.5 | 1;
}

const SCALE = 173.7178;
const TAU = 0.5;
const EPSILON = 1e-6;

interface Scaled {
  readonly mu: number;
  readonly phi: number;
  readonly score: number;
}

const g = (phi: number): number => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expected = (mu: number, o: Scaled): number => 1 / (1 + Math.exp(-g(o.phi) * (mu - o.mu)));

/** Шаг 5: новая волатильность (итерация Иллинойс). */
function newVolatility(phi: number, sigma: number, delta: number, v: number): number {
  const a = Math.log(sigma * sigma);
  const f = (x: number): number => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d * d) - (x - a) / (TAU * TAU);
  };
  let lo = a;
  let hi: number;
  if (delta * delta > phi * phi + v) {
    hi = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k += 1;
    hi = a - k * TAU;
  }
  let fLo = f(lo);
  let fHi = f(hi);
  while (Math.abs(hi - lo) > EPSILON) {
    const c = lo + ((lo - hi) * fLo) / (fHi - fLo);
    const fC = f(c);
    if (fC * fHi <= 0) {
      lo = hi;
      fLo = fHi;
    } else {
      fLo /= 2;
    }
    hi = c;
    fHi = fC;
  }
  return Math.exp(lo / 2);
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** Ограничивает результат, чтобы допустимый рейтинг никогда не давал недопустимый. */
function bounded(r: Rating): Rating {
  return {
    rating: r.rating,
    rd: Math.min(RATING_LIMITS.maxRd, r.rd),
    vol: clamp(r.vol, RATING_LIMITS.minVol, RATING_LIMITS.maxVol),
  };
}

export function updateRating(player: Rating, games: readonly GameResult[]): Rating {
  return bounded(rawUpdate(player, games));
}

function rawUpdate(player: Rating, games: readonly GameResult[]): Rating {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  if (games.length === 0) {
    // Шаг 6 без партий: растёт только неопределённость.
    return { ...player, rd: Math.sqrt(phi * phi + player.vol * player.vol) * SCALE };
  }
  const opponents: Scaled[] = games.map((x) => ({ mu: (x.rating - 1500) / SCALE, phi: x.rd / SCALE, score: x.score }));
  const v = 1 / opponents.reduce((sum, o) => sum + g(o.phi) ** 2 * expected(mu, o) * (1 - expected(mu, o)), 0);
  const gain = opponents.reduce((sum, o) => sum + g(o.phi) * (o.score - expected(mu, o)), 0);
  const sigma = newVolatility(phi, player.vol, v * gain, v);
  const phiStar = Math.sqrt(phi * phi + sigma * sigma);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * gain;
  return { rating: muNew * SCALE + 1500, rd: phiNew * SCALE, vol: sigma };
}
