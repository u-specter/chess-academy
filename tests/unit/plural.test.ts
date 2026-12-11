import { describe, expect, it } from 'vitest';
import { plural } from '../../src/lib/plural';

const DAYS = ['день', 'дня', 'дней'] as const;

describe('plural', () => {
  it.each([
    [0, 'дней'],
    [1, 'день'],
    [2, 'дня'],
    [4, 'дня'],
    [5, 'дней'],
    [11, 'дней'],
    [12, 'дней'],
    [14, 'дней'],
    [21, 'день'],
    [22, 'дня'],
    [111, 'дней'],
    [101, 'день'],
  ])('%i → %s', (n, expected) => {
    expect(plural(n, DAYS)).toBe(expected);
  });
});
