import { describe, it, expect } from 'vitest';

// calc.js ne touche `document` qu'à l'intérieur de fonctions (jamais au top-level) ;
// on le stub par sécurité avant l'import pour un environnement Node.
(globalThis as Record<string, unknown>).document ??= {
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }),
};

const { _internals } = await import('../../public/calc/calc.js');
const tw = (_internals as { towords: Record<string, (n: number) => string> }).towords;

describe('towords — nombre en toutes lettres', () => {
  const cases: Record<string, Array<[number, string]>> = {
    tr: [
      [0, 'sıfır'], [100, 'yüz'], [1000, 'bin'], [1000000, 'bir milyon'],
      [1234, 'bin iki yüz otuz dört'],
      [999999999999, 'dokuz yüz doksan dokuz milyar dokuz yüz doksan dokuz milyon dokuz yüz doksan dokuz bin dokuz yüz doksan dokuz'],
    ],
    ar: [
      [0, 'صفر'], [100, 'مائة'], [200, 'مئتان'], [1000, 'ألف'], [1000000, 'مليون'],
      [1234, 'ألف ومئتان وأربعة وثلاثون'],
    ],
    zh: [
      [0, '零'], [100, '一百'], [101, '一百零一'], [10001, '一万零一'],
      [100001000, '一亿零一千'], [1234, '一千二百三十四'],
      [999999999999, '九千九百九十九亿九千九百九十九万九千九百九十九'],
    ],
  };
  for (const [lang, list] of Object.entries(cases)) {
    for (const [n, words] of list) {
      it(`${lang}(${n})`, () => { expect(tw[lang](n)).toBe(words); });
    }
  }
  it('fr/en/es non régressés', () => {
    expect(tw.fr(1234)).toBe('mille deux cent trente-quatre');
    expect(tw.en(1000000)).toBe('one million');
    expect(tw.es(100)).toBe('cien');
  });
});
