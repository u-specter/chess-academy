import { describe, expect, it } from 'vitest';
import { sanToRu } from '../../src/chess/notation';

describe('sanToRu', () => {
  it.each([
    ['Rd8#', 'Лd8#'],
    ['Nxe5', 'Кxe5'],
    ['Nc7+', 'Кc7+'],
    ['Bb5', 'Сb5'],
    ['Qh5', 'Фh5'],
    ['Kxf2', 'Крxf2'],
    ['e4', 'e4'],
    ['exd5', 'exd5'],
    ['O-O', '0-0'],
    ['O-O-O+', '0-0-0+'],
    ['e8=Q+', 'e8Ф+'],
    ['bxa1=N', 'bxa1К'],
    ['Nbd7', 'Кbd7'],
    ['R1e2', 'Л1e2'],
  ])('%s → %s', (san, ru) => {
    expect(sanToRu(san)).toBe(ru);
  });
});
