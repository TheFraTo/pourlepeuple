import { describe, it, expect } from 'vitest';
import { TOOL_PAGES } from '../../src/config/tools.js';
import { OUTILS_LIES } from '../../src/config/tools-lies.js';

/**
 * Le maillage interne : quels outils une page propose au bas d'elle-même.
 *
 * Avant, la règle était « les six premiers outils de la MÊME CATÉGORIE, dans
 * l'ordre de déclaration du catalogue ». Sur « PDF en PowerPoint », elle proposait donc
 * « Fusionner des PDF », « Diviser un PDF », « Compresser un PDF »… et jamais « Office en
 * PDF », c'est-à-dire l'opération exactement inverse — la seule que le visiteur cherchait
 * peut-être.
 *
 * Ces tests ne jugent pas la PERTINENCE des liens : c'est un travail d'appréciation, qui
 * revient à la relecture. Ils verrouillent ce qui se vérifie mécaniquement — et c'est
 * précisément ce qu'une relecture humaine ne fait pas bien : références mortes, renvois sur
 * soi-même, inverses qui ne se répondent pas, culs-de-sac.
 */

const IDS = new Set(TOOL_PAGES.map((t) => t.id));

describe('graphe des outils liés', () => {
  it('ne référence que des outils qui existent, et jamais lui-même', () => {
    const morts: string[] = [];
    const boucles: string[] = [];
    for (const [source, cibles] of Object.entries(OUTILS_LIES)) {
      if (!IDS.has(source)) morts.push(`source inconnue : ${source}`);
      for (const c of cibles) {
        if (!IDS.has(c)) morts.push(`${source} -> ${c}`);
        if (c === source) boucles.push(source);
      }
    }
    expect(morts, 'un lien mort mène le visiteur sur un 404').toEqual([]);
    expect(boucles, 'une page ne se propose pas elle-même').toEqual([]);
  });

  it('ne propose jamais deux fois le même outil sur une page', () => {
    const doublons: string[] = [];
    for (const [source, cibles] of Object.entries(OUTILS_LIES)) {
      if (new Set(cibles).size !== cibles.length) doublons.push(source);
    }
    expect(doublons).toEqual([]);
  });

  it('l’exemple de référence fonctionne : PDF en PowerPoint ↔ Office en PDF', () => {
    // C'est littéralement la demande : « sur "PPTX vers PDF", proposer "PDF vers PPTX" ».
    // Et dans les deux sens — un maillage à sens unique n'est qu'à moitié utile.
    expect(OUTILS_LIES['pdf-to-pptx'] ?? [], 'l’inverse doit être en TÊTE').toContain('pdf-from-office');
    expect((OUTILS_LIES['pdf-to-pptx'] ?? [])[0]).toBe('pdf-from-office');
    expect(OUTILS_LIES['pdf-from-office'] ?? []).toContain('pdf-to-pptx');
  });

  it('les autres paires inverses évidentes se répondent dans les deux sens', () => {
    // Une paire inverse à sens unique est une erreur de saisie, pas un choix : si A mène à B
    // parce que B défait A, alors B doit mener à A.
    const PAIRES: Array<[string, string]> = [
      ['pdf-from-images', 'pdf-to-images'],
      ['pdf-protect', 'pdf-unlock'],
      ['pdf-from-office', 'pdf-to-office'],
      ['doc-csv-excel', 'doc-excel-json'],
      ['doc-excel-json', 'doc-json-excel'],
      ['qr-generate', 'qr-read'],
      ['priv-exif', 'priv-strip-exif'],
    ];
    const manquants: string[] = [];
    for (const [a, b] of PAIRES) {
      if (!(OUTILS_LIES[a] ?? []).includes(b)) manquants.push(`${a} -> ${b}`);
      if (!(OUTILS_LIES[b] ?? []).includes(a)) manquants.push(`${b} -> ${a}`);
    }
    expect(manquants).toEqual([]);
  });

  it('chaque outil du catalogue a au moins trois voisins', () => {
    // Sinon la section « Outils similaires » a l'air abandonnée. Le repli par catégorie existe
    // pour ça, mais ce test porte sur le GRAPHE : c'est lui qui doit être complet.
    const pauvres = TOOL_PAGES
      .filter((t) => (OUTILS_LIES[t.id] ?? []).length < 3)
      .map((t) => t.id);
    expect(pauvres, 'outils au maillage trop pauvre').toEqual([]);
  });

  it('aucun outil n’est un cul-de-sac : tous sont atteints par au moins un autre', () => {
    // Un outil vers lequel personne ne pointe n'est joignable que par la recherche ou par sa
    // page de catégorie. C'est le genre de trou qu'on ne voit jamais à l'œil.
    const atteints = new Set(Object.values(OUTILS_LIES).flat());
    const orphelins = TOOL_PAGES.filter((t) => !atteints.has(t.id)).map((t) => t.id);
    expect(orphelins, 'personne ne mène à ces outils').toEqual([]);
  });

  it('le maillage traverse les catégories, il ne s’y enferme pas', () => {
    // Le défaut de l'ancienne règle, mesurable : elle produisait 100 % de liens intra-catégorie.
    // On n'exige pas un quota par outil — certains n'ont honnêtement aucun voisin utile
    // ailleurs —, mais le graphe pris dans son ensemble doit en contenir une part réelle.
    const cat = new Map(TOOL_PAGES.map((t) => [t.id, t.group]));
    let total = 0;
    let traversants = 0;
    for (const [source, cibles] of Object.entries(OUTILS_LIES)) {
      for (const c of cibles) {
        total += 1;
        if (cat.get(source) !== cat.get(c)) traversants += 1;
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(traversants / total, 'un maillage qui reste dans sa catégorie ne vaut pas mieux que l’ancien')
      .toBeGreaterThan(0.1);
  });
});
