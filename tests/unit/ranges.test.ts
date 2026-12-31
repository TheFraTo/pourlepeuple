import { describe, it, expect } from 'vitest';
import { parseRanges } from '../../src/services/pdf/split.service.js';

describe('parseRanges', () => {
  it('page unique', () => expect(parseRanges('3', 10)).toEqual([2]));
  it('plage simple', () => expect(parseRanges('1-3', 10)).toEqual([0, 1, 2]));
  it('liste mixte', () => expect(parseRanges('1-2,5,7-8', 10)).toEqual([0, 1, 4, 6, 7]));
  it('fin ouverte (8-)', () => expect(parseRanges('8-', 10)).toEqual([7, 8, 9]));
  it('ignore les espaces', () => expect(parseRanges(' 1 , 3 ', 5)).toEqual([0, 2]));

  it('rejette hors limites', () => expect(() => parseRanges('11', 10)).toThrow());
  it('rejette start > end', () => expect(() => parseRanges('5-2', 10)).toThrow());
  it('rejette une spec vide', () => expect(() => parseRanges('', 10)).toThrow());
  it('rejette un token non numérique', () => expect(() => parseRanges('a-b', 10)).toThrow());
});
