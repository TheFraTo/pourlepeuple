import { describe, expect, it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import { outputPath } from '../../src/utils/tmp.js';
import { traiterTexte } from '../../src/services/docs/text.service.js';
import { countTextData, diffTexts } from '../../src/services/docs/text.service.js';

/**
 * Le site tient sur un seul fil d'exécution : un calcul trop long sur le texte d'un visiteur
 * bloque tous les autres. Les délais laissent une large marge à une machine lente.
 */
const duree = async (f: () => unknown): Promise<number> => {
  const t = performance.now();
  await f();
  return performance.now() - t;
};
const fichier = async (contenu: string): Promise<string> => {
  const p = outputPath('t.txt');
  await writeFile(p, contenu);
  return p;
};

describe('textes piégés', () => {
  it('retire les espaces de fin de ligne, sans gel sur une longue suite d’espaces', async () => {
    const md = async (t: string): Promise<string> => readFile(await traiterTexte('markdown', [await fichier(t)], 'd.md'), 'utf8');
    expect(await md('a  \n b\t\r\n\nc ')).toBe('## Page 1\n\na\n b\n\nc\n');
    expect(await duree(() => md(`x${' '.repeat(400_000)}x`))).toBeLessThan(5_000);
  });

  it('compare vite des lignes très longues et presque identiques', async () => {
    const texte = (fin: string): string => Array.from({ length: 1_500 }, (_, i) => `${'x'.repeat(5_000)}${i % 7}${fin}`).join('\n');
    const [a, b] = await Promise.all([fichier(texte('a')), fichier(texte('b'))]);
    expect(await duree(() => diffTexts(a, b))).toBeLessThan(5_000);
  });

  it('rend le même rapport qu’avant sur un cas simple', async () => {
    const r = await readFile(await diffTexts(await fichier('un\ndeux\ntrois'), await fichier('un\ntrois\nquatre')), 'utf8');
    expect(r).toContain('- 2: deux');
    expect(r).toContain('+ 3: quatre');
  });

  it('compte comme avant', async () => {
    const texte = '  Été 2026,\u00a0déjà !\n\nDeux  mots\r\n \nfin\n';
    expect(await countTextData(await fichier(texte))).toEqual({
      characters: texte.length,
      charactersNoSpaces: texte.replace(/\s/g, '').length,
      words: texte.match(/\S+/g)!.length,
      lines: 5,
      paragraphs: 3,
    });
  });
});
