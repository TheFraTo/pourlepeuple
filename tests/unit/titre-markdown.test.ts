import { describe, expect, it } from 'vitest';
import { titreDuTexte } from '../../src/services/docs/pandoc.service.js';

describe('titre d’un document Markdown', () => {
  it.each([
    ['# Mon titre\n\ntexte', 'Mon titre'],
    ['intro\n\n   #   Mon titre   ##  \nsuite', 'Mon titre'],
    ['# C#\n', 'C'],
    ['## Sous-titre\n# Titre', 'Titre'],
    ['<h1 class="a">Mon <b>titre</b></h1>', 'Mon titre'],
    ['<H1>\nSur deux lignes\n</H1>', 'Sur deux lignes'],
    ['# <em>Titre</em> balisé', 'Titre balisé'],
    ['#sans espace', 'Document'],
    ['#   \ntexte', 'Document'],
    ['<h1>jamais fermé', 'Document'],
    ['', 'Document'],
  ])('%j donne %j', (texte, titre) => {
    expect(titreDuTexte(texte)).toBe(titre);
  });

  it('borne la longueur', () => {
    expect(titreDuTexte(`# ${'mot '.repeat(500)}`).length).toBeLessThanOrEqual(120);
  });

  // Le calcul se fait dans le processus du site : une lecture lente fige toutes les pages.
  it.each([
    ['espaces', `# a${' '.repeat(8000)}b`],
    ['dièses', `# a${' #'.repeat(4000)}b`],
    ['lignes vides', `${'\n'.repeat(8000)}x`],
    ['balises ouvertes', '<h1'.repeat(2700)],
    ['titres jamais fermés', '<h1>'.repeat(2000)],
    ['chevrons', `# ${'<'.repeat(8000)}`],
  ])('reste rapide sur un texte piégé : %s', (_nom, texte) => {
    const debut = performance.now();
    titreDuTexte(texte);
    expect(performance.now() - debut).toBeLessThan(50);
  }, 60_000);
});
