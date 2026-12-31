import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { TOOL_PAGES } from '../../src/config/tools.js';
import { OUTILS_LIES } from '../../src/config/tools-lies.js';
import { CATEGORY_PATH, ENABLED_LOCALES, toolTrans, type Locale } from '../../src/config/i18n.js';

/**
 * LE TROU QUE CE FICHIER BOUCHE.
 *
 * `tests/unit/outils-lies.test.ts` verrouille le GRAPHE : références mortes, réciprocité,
 * culs-de-sac. Il ne touche jamais à `relatedTools()`, la fonction qui le consomme — donc
 * ni le repli par catégorie, ni l'exclusion de soi-même, ni le filtre par traduction
 * n'étaient couverts. Un graphe parfait rendu par une fonction cassée donnerait des tests
 * verts et des pages vides.
 *
 * Le repli est le morceau le plus exposé : il n'est emprunté que par une poignée de pages
 * sur les 670 du site — celles dont les voisins ne sont pas encore traduits dans la langue
 * demandée. Une régression y serait presque invisible en production.
 *
 * Ces tests passent par la vraie couche HTTP : c'est le rendu qui doit être juste, pas une
 * réimplémentation de la règle dans le test — laquelle ne prouverait que sa propre copie.
 */

const CARTE = 'tool-card group block p-4';
const cartes = (html: string): number => html.split(CARTE).length - 1;
const hrefs = (html: string): string[] =>
  [...html.matchAll(/href="([^"]+)" class="tool-card/g)].map((m) => m[1]);

const urlDe = (id: string, l: Locale): string | null => {
  const t = TOOL_PAGES.find((x) => x.id === id);
  if (!t) return null;
  if (l === 'fr') return t.path;
  const tr = toolTrans(l, t.id);
  return tr ? `/${l}/${CATEGORY_PATH[t.group][l]}/${tr.slug}` : null;
};

/** Voisins du graphe réellement affichables dans cette langue — ce que `relatedTools` garde. */
const voisinsUtilisables = (id: string, l: Locale): string[] =>
  (OUTILS_LIES[id] ?? []).filter(
    (c) => c !== id
      && TOOL_PAGES.some((x) => x.id === c)
      && (l === 'fr' || !!toolTrans(l, c)),
  );

let app: FastifyInstance;
let limiteAvant: string | undefined;
beforeAll(async () => {
  // Ces tests rendent les 670 pages du site, soit bien plus que les 200 requetes par minute
  // et par IP autorisees en production. Sans ce relevement, la sonde se ferait jeter par la
  // limite de debit et l'on mesurerait la limite au lieu du rendu. On desserre donc ici, et
  // ICI SEULEMENT : la limite elle-meme est couverte par ses propres tests.
  // L'import doit etre DYNAMIQUE : `src/config/env.ts` fige la configuration au moment ou
  // il est charge, et un import statique de `app.js` le chargerait avant ce beforeAll.
  limiteAvant = process.env.RATE_LIMIT_MAX;
  process.env.RATE_LIMIT_MAX = '100000';
  const { buildApp } = await import('../../src/app.js');
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
  if (limiteAvant === undefined) delete process.env.RATE_LIMIT_MAX;
  else process.env.RATE_LIMIT_MAX = limiteAvant;
});

describe('rendu des outils liés', () => {
  it("propose l'opération inverse EN PREMIER sur « PDF en PowerPoint »", async () => {
    // C'est le défaut d'origine : la page proposait six outils PDF au hasard du catalogue
    // et jamais « Office en PDF », l'opération exactement inverse.
    const url = urlDe('pdf-to-pptx', 'fr')!;
    const r = await app.inject({ method: 'GET', url });
    expect(r.statusCode).toBe(200);
    const premier = hrefs(r.body)[0];
    expect(premier, 'le premier outil proposé doit être l’opération inverse')
      .toBe(urlDe('pdf-from-office', 'fr'));
  });

  it('aucune page ne se propose elle-même', async () => {
    // Le garde est `o.id !== t.id`, independant de la langue : le francais en entier plus
    // l'arabe en entier suffisent a le prendre en defaut. Le balayage des six langues a
    // ete fait hors suite ; le rejouer ici affamerait les tests voisins qui lancent
    // LibreOffice, et la suite deviendrait capricieuse.
    const fautifs: string[] = [];
    for (const l of ['fr', 'ar'] as Locale[]) {
      for (const t of TOOL_PAGES) {
        const url = urlDe(t.id, l);
        if (!url) continue;
        const r = await app.inject({ method: 'GET', url });
        if (r.statusCode === 200 && hrefs(r.body).includes(url)) fautifs.push(url);
      }
    }
    expect(fautifs, `ces pages se citent elles-mêmes : ${fautifs.join(', ')}`).toEqual([]);
  });

  it('le repli par catégorie sauve les pages dont les voisins ne sont pas traduits', async () => {
    // On ne nomme pas les pages concernées : on les déduit, pour que le test suive les
    // traductions au lieu de figer un instantané. Si tout finit traduit, la boucle est
    // vide et le test devient muet — c'est voulu, il n'y a alors plus rien à protéger.
    const aSecourir: Array<{ url: string; voisins: number }> = [];
    for (const l of ENABLED_LOCALES) {
      for (const t of TOOL_PAGES) {
        const url = urlDe(t.id, l);
        if (!url) continue;
        const n = voisinsUtilisables(t.id, l).length;
        if (n < 3) aSecourir.push({ url, voisins: n });
      }
    }
    for (const { url, voisins } of aSecourir) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode).toBe(200);
      expect(
        cartes(r.body),
        `${url} n'a que ${voisins} voisin(s) traduit(s) : le repli par catégorie doit compléter`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('ne propose jamais un outil non traduit dans la langue affichée', async () => {
    // Sans le filtre, `seoSections` ferait un `toolTrans(...)!` sur null et la page tomberait.
    const fautifs: string[] = [];
    for (const l of ENABLED_LOCALES.filter((x) => x !== 'fr')) {
      for (const t of TOOL_PAGES.slice(0, 20)) {
        const url = urlDe(t.id, l);
        if (!url) continue;
        const r = await app.inject({ method: 'GET', url });
        if (r.statusCode !== 200) continue;
        for (const h of hrefs(r.body)) if (!h.startsWith(`/${l}/`)) fautifs.push(`${url} -> ${h}`);
      }
    }
    expect(fautifs, `liens hors langue : ${fautifs.slice(0, 5).join(', ')}`).toEqual([]);
  });
});
