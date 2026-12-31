import { describe, it, expect } from 'vitest';
import { clampInt, toInt, pick } from '../../src/utils/parse.js';

describe('toInt', () => {
  it('convertit', () => expect(toInt('42')).toBe(42));
  it('undefined si vide', () => expect(toInt('')).toBeUndefined());
  it('undefined si non numérique', () => expect(toInt('abc')).toBeUndefined());
});

describe('clampInt', () => {
  it('borne haute', () => expect(clampInt('200', 80, 1, 100)).toBe(100));
  it('borne basse', () => expect(clampInt('0', 80, 1, 100)).toBe(1));
  it('valeur valide', () => expect(clampInt('50', 80, 1, 100)).toBe(50));
  it('défaut si absent', () => expect(clampInt(undefined, 80, 1, 100)).toBe(80));
});

describe('pick', () => {
  it('champ prioritaire', () => expect(pick({ k: 'a' }, { k: 'b' }, 'k')).toBe('a'));
  it('fallback query', () => expect(pick({}, { k: 'b' }, 'k')).toBe('b'));
  it('champ vide → fallback query', () => expect(pick({ k: '' }, { k: 'b' }, 'k')).toBe('b'));
  it('undefined si absent partout', () => expect(pick({}, {}, 'k')).toBeUndefined());
});
