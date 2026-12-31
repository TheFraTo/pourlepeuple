import { readFile, stat, writeFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';
import { changeCaseText, countTextData, diffTexts } from '../../src/services/docs/text.service.js';

const fichier = async (contenu: string): Promise<string> => {
  const p = outputPath('t.txt');
  await writeFile(p, contenu);
  return p;
};
const casse = async (texte: string, mode: string): Promise<string> => readFile(await changeCaseText(await fichier(texte), mode), 'utf8');
beforeAll(ensureDirs);

describe('textes énormes', () => {
  it('garde le site disponible pendant le calcul', async () => {
    const p = await fichier('a \n'.repeat(10_000_000));
    let pireAttente = 0;
    let dernier = performance.now();
    const pouls = setInterval(() => { pireAttente = Math.max(pireAttente, performance.now() - dernier); dernier = performance.now(); }, 20);
    try {
      expect(await countTextData(p)).toMatchObject({ words: 10_000_000, lines: 10_000_000, paragraphs: 1 });
      expect((await stat(await changeCaseText(p, 'title'))).size).toBe(30_000_000);
      expect(await readFile(await diffTexts(p, p), 'utf8')).toContain('10000001 lignes');
    } finally {
      clearInterval(pouls);
    }
    expect(pireAttente).toBeLessThan(500);
  }, 60_000);

  it.each([
    ['title', 'élan DU nord\nl’été', 'Élan Du Nord\nL’été'],
    ['sentence', '  bonjour LE monde. ça va ?  oui!non\nfin', '  Bonjour le monde. Ça va ?  Oui!non\nfin'],
    ['upper', 'été', 'ÉTÉ'],
    ['lower', 'ÉTÉ', 'été'],
    ['inconnu', 'Été', 'Été'],
  ])('change la casse (%s)', async (mode, avant, apres) => {
    expect(await casse(avant, mode)).toBe(apres);
  });

  it('ne coupe pas un caractère à la limite de deux morceaux', async () => {
    const texte = `${'a'.repeat(65_535)}😀 b`;
    expect(await casse(texte, 'title')).toBe(`A${'a'.repeat(65_534)}😀 B`);
  });
});
