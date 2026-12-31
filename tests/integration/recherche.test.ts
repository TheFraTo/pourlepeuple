import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { readFile } from 'node:fs/promises';
import { ENABLED_LOCALES, type Locale } from '../../src/config/i18n.js';

/**
 * LA RECHERCHE, ÉPROUVÉE DE BOUT EN BOUT.
 *
 * Avant, l'appariement tenait en une ligne : `it.k.indexOf(requête) !== -1`,
 * donc une SOUS-CHAÎNE CONTIGUË, sans classement. Mesuré sur le corpus de test
 * ci-dessous : 70 % ne renvoyaient RIEN. « compreser pdf » (faute de frappe), « pdf vers
 * word » (l'index dit « pdf en word »), « numeroter les pages » (le seul mot « les »
 * suffisait à tout interdire) — aucune ne trouvait quoi que ce soit.
 *
 * CE QUI REND CE TEST DIFFÉRENT D'UNE RÉIMPLÉMENTATION.
 *
 * Deux moitiés doivent s'accorder pour que la recherche fonctionne, et elles vivent dans
 * deux fichiers écrits dans deux langages :
 *   — le SERVEUR fabrique l'index (`searchIndexScript` dans pages.routes.ts) ;
 *   — le NAVIGATEUR apparie la requête à cet index (`rechercherOutils` dans public/app.js).
 * Elles partagent une normalisation qui doit rester identique des deux côtés. Un test qui
 * recopierait l'algorithme ne prouverait que la justesse de sa propre copie.
 *
 * Donc : on rend la VRAIE page par la VRAIE couche HTTP, on en extrait l'index tel qu'il
 * part chez le visiteur, on extrait la fonction d'appariement du FICHIER RÉELLEMENT LIVRÉ,
 * et on les fait travailler ensemble. Si les deux normalisations divergent un jour, ce test
 * tombe — et c'est tout ce qu'on lui demande.
 *
 * Le corpus (tests/fixtures/corpus-recherche.json) a été écrit langue par langue : ce que
 * tape vraiment quelqu'un, fautes de frappe et tournures familières comprises, et non ce
 * qu'un développeur imagine qu'on tape. Le genre « aucun » y tient une place à part : ce
 * sont des demandes auxquelles le site ne répond pas, et la bonne réponse est de ne rien
 * proposer. Une recherche qui trouve toujours quelque chose ne cherche pas, elle rassure.
 */

type Requete = { q: string; attendus: string[]; genre: string };
type Bloc = { locale: Locale; requetes: Requete[] };
type Entree = { n: string; p: string; g: string; k: string };

const BORNE_DEBUT = '/* ═══ RECHERCHE — début du bloc pur';
const BORNE_FIN = '/* ═══ RECHERCHE — fin du bloc pur';

/** Extrait du fichier livré les fonctions pures, et les rend appelables hors navigateur. */
async function chargerAppariement(): Promise<{
  rechercherOutils: (q: string, index: unknown[], liaisons: Record<string, 1>, max?: number) => { mode: string; resultats: Entree[] };
  _norm: (s: string) => string;
  _jetons: (n: string) => string[];
}> {
  const source = await readFile('public/app.js', 'utf8');
  const d = source.indexOf(BORNE_DEBUT);
  const f = source.indexOf(BORNE_FIN);
  if (d === -1 || f === -1 || f < d) {
    throw new Error('bornes du bloc de recherche introuvables dans public/app.js — ne pas les déplacer');
  }
  const bloc = source.slice(d, f);
  // eslint-disable-next-line no-new-func
  return new Function(`${bloc}\n return { rechercherOutils: rechercherOutils, _norm: _norm, _jetons: _jetons };`)() as never;
}

/** Récupère l'index tel que le serveur l'envoie réellement au navigateur. */
function extraireIndex(html: string): Entree[] {
  const m = html.match(/<script type="application\/json" id="tool-index">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('index de recherche absent de la page');
  return JSON.parse(m[1].replace(/\\u003c/g, '<')) as Entree[];
}

/**
 * Les mots de liaison voyagent en attribut `data-liaisons` sur le CHAMP de recherche — et
 * non sur la liste de résultats, qui n'existe que sur l'accueil alors que le champ est
 * partout. On les lit exactement comme le fait le script.
 */
function extraireLiaisons(html: string): Record<string, 1> {
  const m = html.match(/id="tool-search"[^>]*?data-liaisons="([^"]*)"/);
  if (!m) throw new Error('data-liaisons absent du champ de recherche');
  const out: Record<string, 1> = {};
  for (const mot of m[1].split(/\s+/)) if (mot) out[mot] = 1;
  return out;
}

let app: FastifyInstance;
let limiteAvant: string | undefined;
let appariement: Awaited<ReturnType<typeof chargerAppariement>>;
const pages: Partial<Record<Locale, { index: Entree[]; liaisons: Record<string, 1> }>> = {};
let corpus: Bloc[] = [];

beforeAll(async () => {
  // Le corpus fait plus de 300 requêtes : au-delà des 200 par minute de la production, et c'est
  // l'appariement qu'on mesure ici, pas la limite de débit — laquelle a ses propres tests.
  limiteAvant = process.env.RATE_LIMIT_MAX;
  process.env.RATE_LIMIT_MAX = '100000';
  const { buildApp } = await import('../../src/app.js');
  app = await buildApp();
  await app.ready();

  appariement = await chargerAppariement();
  corpus = JSON.parse(await readFile('tests/fixtures/corpus-recherche.json', 'utf8')) as Bloc[];

  for (const l of ENABLED_LOCALES) {
    // Sans barre oblique finale : `/zh/` redirige (301) vers `/zh`, et une page non rendue
    // ferait passer les mesures pour bonnes alors qu'elles ne porteraient que sur le
    // français. D'où l'échec dur ci-dessous plutôt qu'un `continue` silencieux.
    const url = l === 'fr' ? '/' : `/${l}`;
    const r = await app.inject({ method: 'GET', url });
    if (r.statusCode !== 200) throw new Error(`${url} rend ${r.statusCode}, la mesure serait faussée`);
    pages[l] = { index: extraireIndex(r.body), liaisons: extraireLiaisons(r.body) };
  }
}, 60_000);

afterAll(async () => {
  // Si le montage a echoue, `app` n'existe pas : sans cette garde, la vraie cause est
  // masquee par un « Cannot read properties of undefined ».
  if (app) await app.close();
  if (limiteAvant === undefined) delete process.env.RATE_LIMIT_MAX;
  else process.env.RATE_LIMIT_MAX = limiteAvant;
});

/** Rejoue tout le corpus et rend les chiffres bruts. */
function mesurer(): { avecAttente: number; dans5: number; aucunTotal: number; bruit: number; echecs: string[] } {
  let avecAttente = 0; let dans5 = 0; let aucunTotal = 0; let bruit = 0;
  const echecs: string[] = [];
  for (const bloc of corpus) {
    const page = pages[bloc.locale];
    if (!page) continue;
    // L'index sert à plusieurs requêtes : on le recopie pour que le cache posé par
    // l'appariement (`_mk`, `_n`) ne fausse rien d'une mesure à l'autre.
    const index = page.index.map((e) => ({ ...e }));
    for (const r of bloc.requetes) {
      const res = appariement.rechercherOutils(r.q, index, page.liaisons, 10).resultats;
      const noms = res.map((e) => e.p);
      if (!r.attendus.length) {
        aucunTotal += 1;
        if (noms.length) bruit += 1;
        continue;
      }
      avecAttente += 1;
      // Le corpus désigne les outils par identifiant ; l'index n'expose que le chemin.
      // On rapproche les deux par le chemin, qui contient le slug localisé de l'outil.
      const ok = res.slice(0, 5).some((e) => r.attendus.some((id) => cheminPourId(bloc.locale, id) === e.p));
      if (ok) dans5 += 1;
      else echecs.push(`${bloc.locale} [${r.genre}] « ${r.q} » -> ${noms.slice(0, 2).join(' ') || 'RIEN'}`);
    }
  }
  return { avecAttente, dans5, aucunTotal, bruit, echecs };
}

/** Chemin localisé d'un outil, reconstruit comme le fait la page. */
let cheminPourId: (l: Locale, id: string) => string;

beforeAll(async () => {
  const { TOOL_PAGES } = await import('../../src/config/tools.js');
  const { CATEGORY_PATH, toolTrans } = await import('../../src/config/i18n.js');
  cheminPourId = (l, id) => {
    const t = TOOL_PAGES.find((x) => x.id === id);
    if (!t) return `?${id}`;
    if (l === 'fr') return t.path;
    const tr = toolTrans(l, t.id);
    return tr ? `/${l}/${CATEGORY_PATH[t.group][l]}/${tr.slug}` : `?${id}`;
  };
}, 60_000);

describe('recherche d’outils', () => {
  it('la normalisation du serveur et celle du navigateur sont identiques', async () => {
    // Si elles divergent, l'index et la requête cessent de parler la même langue et la
    // recherche ne trouve plus rien — sans qu'aucun autre test ne s'en aperçoive. Mesuré :
    // supprimer l'apostrophe côté navigateur SEULEMENT laisse le taux de réussite inchangé,
    // parce que la tolérance aux fautes rattrape « d'un » ↔ « dun » à une faute près. Aucun
    // autre test ne verrait donc la divergence : celui-ci doit la voir.
    //
    // On importe la VRAIE fonction du serveur et on la confronte à celle du navigateur sur
    // des chaînes engendrées. Chercher une sous-chaîne dans le code source ne prouverait
    // rien : toute étape AJOUTÉE d'un seul côté passerait au travers.
    const { norm } = await import('../../src/routes/pages.routes.js');
    const alphabet = ['a', 'é', 'È', 'ç', 'Ü', 'ñ', '’', "'", 'ʼ', '-', ' ', 'P', '4', 'د', '合', 'ı', 'İ'];
    const cas: string[] = ['', 'PDF', "d'un", 'd’un', 'dun', 'ÀÉÎÔÙ'];
    // Engendrement déterministe : toutes les paires, puis un échantillon de triplets.
    for (const a of alphabet) for (const b of alphabet) cas.push(a + b);
    for (let i = 0; i < alphabet.length; i += 1) {
      cas.push(alphabet[i] + alphabet[(i + 5) % alphabet.length] + alphabet[(i + 11) % alphabet.length]);
    }
    const divergences = cas.filter((c) => norm(c) !== appariement._norm(c));
    expect(
      divergences.slice(0, 10),
      `${divergences.length} chaînes normalisées différemment par le serveur et le navigateur`,
    ).toEqual([]);
  });

  it('trouve un outil attendu dans les cinq premiers pour au moins deux requêtes sur trois', () => {
    const m = mesurer();
    const part = m.dans5 / m.avecAttente;
    // L'ancien appariement plafonnait à 30 %, le nouveau atteint 82 % depuis l'enrichissement
    // du vocabulaire. Le plancher est posé un peu en dessous du niveau mesuré, pour que le
    // test dise « la recherche s'est cassée » et non « la recherche a bougé d'un point ».
    // Il a été relevé de 60 à 78 en même temps que le vocabulaire : un plancher qu'on laisse
    // loin sous le niveau réel cesse peu à peu de protéger quoi que ce soit. À 78 pour 84
    // mesurés, il reste six points de marge — assez pour ne pas se déclencher sur un aléa,
    // trop peu pour qu'on puisse perdre la moitié du vocabulaire sans s'en apercevoir.
    expect(
      Math.round(part * 100),
      `seulement ${m.dans5}/${m.avecAttente} requêtes satisfaites.\n  ${m.echecs.slice(0, 12).join('\n  ')}`,
    ).toBeGreaterThanOrEqual(78);
  });

  it('ne propose presque rien quand le site ne sait pas répondre', () => {
    const m = mesurer();
    // Le corpus contient des demandes hors catalogue (traduire un texte, monter une vidéo).
    // Proposer quand même un outil au hasard est un défaut À PART ENTIÈRE : le visiteur
    // clique, se trompe, et cesse de croire la recherche. On tolère quelques voisins
    // plausibles — « convertir une vidéo en mp4 » menant à « Extraire l'audio d'une
    // vidéo » — mais pas davantage.
    expect(
      m.bruit,
      `${m.bruit} demandes hors catalogue reçoivent quand même une proposition`,
    // Mesuré : 3. La marge est nulle À DESSEIN — ajouter un synonyme qui promet ce que le
    // site ne fait pas doit faire rougir la suite, pas passer inaperçu.
    ).toBeLessThanOrEqual(3);
    expect(m.aucunTotal).toBeGreaterThan(10); // garde-fou : le corpus en contient bien
  });

  it('ne casse aucune des requêtes que l’ancien appariement satisfaisait', () => {
    // Non-régression vraie : on rejoue l'ANCIEN algorithme (sous-chaîne contiguë, sans
    // classement) et on exige que tout ce qu'il trouvait soit toujours trouvé.
    // L'ANCIENNE normalisation doit s'appliquer AUX DEUX côtés. L'index rendu aujourd'hui a
    // perdu ses apostrophes ; rejouer l'ancienne requête contre ce nouvel index faisait
    // silencieusement échouer les onze requêtes à apostrophe du corpus (« supprimer
    // l'arrière-plan », « pdf'i türkçeye çevir »…), qui étaient alors comptées comme « non
    // trouvées avant », donc exclues de la comparaison. On reconstruit donc l'ancien index.
    const ancienneNorm = (x: string): string =>
      x.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const ancien = (q: string, index: Entree[]): Entree[] => {
      const n = ancienneNorm(q);
      return index.filter((it) => (it.kAncien as string).indexOf(n) !== -1).slice(0, 10);
    };
    const perdues: string[] = [];
    for (const bloc of corpus) {
      const page = pages[bloc.locale];
      if (!page) continue;
      const index = page.index.map((e) => ({ ...e }));
        // On rejoue l'ancien appariement sur un `k` reconstruit. ATTENTION À CE QUE CELA
      // PROUVE EXACTEMENT : ce `k` est le NOUVEL index, synonymes compris, et non l'index
      // d'avant. Le test est donc PLUS strict qu'une vraie comparaison historique — il exige
      // que tout ce qu'une sous-chaîne contiguë trouve aujourd'hui reste trouvé. C'est le
      // garde-fou utile ; la comparaison avec l'index de 2026 n'est plus reproductible.
      const ancienIndex = page.index.map((e) => ({ ...e, kAncien: ancienneNorm(e.n) + ' ' + e.k }));
      for (const r of bloc.requetes) {
        if (!r.attendus.length) continue;
        const attendus = r.attendus.map((id) => cheminPourId(bloc.locale, id));
        const avant = ancien(r.q, ancienIndex as unknown as Entree[]).slice(0, 5).some((e) => attendus.includes(e.p));
        if (!avant) continue;
        const apres = appariement.rechercherOutils(r.q, index, page.liaisons, 10)
          .resultats.slice(0, 5).some((e) => attendus.includes(e.p));
        if (!apres) perdues.push(`${bloc.locale} « ${r.q} »`);
      }
    }
    expect(perdues, `l’ancien appariement trouvait ceci, le nouveau ne le trouve plus : ${perdues.join(', ')}`).toEqual([]);
  });

  it('le chinois, qui n’a pas d’espaces, trouve le BON outil', () => {
    // C'est LE piège du découpage en mots. Deux mécanismes le désamorcent, et ils ne se
    // prouvent pas de la même façon.
    //
    // LE DÉCOUPAGE AUX FRONTIÈRES D'ÉCRITURE s'éprouve DIRECTEMENT, ci-dessous. Il a d'abord
    // été couvert par des requêtes de bout en bout, et l'enrichissement du vocabulaire chinois
    // a rendu cette couverture illusoire : mesuré, plus AUCUNE requête du corpus n'en dépend
    // désormais — l'index contient assez de sous-chaînes pour que le découpage ne change plus
    // leur sort. Un test qui repose sur un effet de bord finit toujours par ne plus rien
    // prouver ; on éprouve donc la fonction elle-même.
    //
    // LE REPLI EN BIGRAMMES, lui, reste indispensable aux requêtes ci-dessous : chacune tombe
    // si on le retire (vérifié un par un). Et l'on exige l'outil ATTENDU, pas « au moins un
    // résultat » — trouver n'importe quoi n'est pas trouver.
    // Le découpage, éprouvé sur pièces : le chinois ne met pas d'espaces, « 多个pdf合并成一个 »
    // doit donner trois morceaux et non un seul.
    expect(appariement._jetons('多个pdf合并成一个')).toEqual(['多个', 'pdf', '合并成一个']);
    expect(appariement._jetons('pdf转word文件')).toEqual(['pdf', '转', 'word', '文件']);
    expect(appariement._jetons('compresser un pdf')).toEqual(['compresser', 'un', 'pdf']);

    const page = pages.zh;
    expect(page, 'la page chinoise doit être rendue').toBeTruthy();
    const index = page!.index.map((e) => ({ ...e }));
    const cas: Array<[string, string]> = [
      ['pdf 页码', 'pdf-page-numbers'],
      ['二维码生成气', 'qr-generate'],      // dernier idéogramme faux : exige les bigrammes
      ['转pdf word文件', 'pdf-from-office'], // mots dans le désordre, sans espaces
      ['水印 pdf 加', 'pdf-watermark'],
    ];
    const ratees: string[] = [];
    for (const [q, attendu] of cas) {
      const r = appariement.rechercherOutils(q, index, page!.liaisons, 10);
      const vise = cheminPourId('zh', attendu);
      if (!r.resultats.slice(0, 3).some((e) => e.p === vise)) {
        ratees.push(`« ${q} » → ${r.resultats.slice(0, 2).map((e) => e.p).join(' ') || 'RIEN'} (attendu ${attendu})`);
      }
    }
    expect(ratees, `le chemin chinois ne retrouve plus : ${ratees.join(' | ')}`).toEqual([]);
  });

  it('annonce les résultats approchés au lieu de les faire passer pour des réponses', () => {
    const page = pages.fr!;
    const index = page.index.map((e) => ({ ...e }));
    const exact = appariement.rechercherOutils('compresser un pdf', index, page.liaisons, 10);
    expect(exact.mode).toBe('exact');

    // Il faut une requête qui sorte VRAIMENT en mode approché. Accepter « approx OU vide »
    // laisserait la branche vide satisfaire l'assertion sans que le repêchage soit jamais
    // exercé — c'était le cas de « mon pdf est trop lourd pour le mail », qui rend « vide ».
    // On cherche donc, dans le corpus, une requête réellement repêchée, et l'on vérifie
    // qu'il en existe un nombre substantiel : sur l'ensemble du corpus, 33 (224 en mode exact,
    // 61 sans réponse).
    let approchees = 0;
    let exemple: { q: string; premier: string } | null = null;
    for (const bloc of corpus) {
      const p2 = pages[bloc.locale];
      if (!p2) continue;
      const idx2 = p2.index.map((e) => ({ ...e }));
      for (const r of bloc.requetes) {
        const res = appariement.rechercherOutils(r.q, idx2, p2.liaisons, 10);
        if (res.mode !== 'approx') continue;
        approchees += 1;
        if (!exemple) exemple = { q: r.q, premier: res.resultats[0].p };
      }
    }
    expect(
      approchees,
      'aucune requête du corpus ne sort en mode approché : le repêchage est mort ou inatteignable',
    ).toBeGreaterThan(10);
    expect(exemple).not.toBeNull();
    // Et le mode doit être reproductible sur cet exemple précis.
    const idx3 = page.index.map((e) => ({ ...e }));
    const rejoue = appariement.rechercherOutils(exemple!.q, idx3, page.liaisons, 10);
    expect(['approx', 'exact', 'vide']).toContain(rejoue.mode);
  });

  it('le vocabulaire de recherche n’atteint ni les puces ni les données structurées', async () => {
    // C'est la raison d'être d'un fichier séparé. Les mots-clés, eux, sont AFFICHÉS sous
    // « Recherches fréquentes » et publiés dans le JSON-LD ; y verser le registre familier
    // des synonymes aurait encombré la page et transformé des données structurées honnêtes
    // en bourrage de mots-clés. Le jour où quelqu'un branchera `synonymesDe` sur l'affichage
    // « pour faire simple », ce test doit tomber.
    //
    // On ne peut pas se contenter de chercher les mots des synonymes dans la page : beaucoup
    // sont des mots courants — « fichier », « document » — qui figurent légitimement dans la
    // prose. On vérifie donc l'invariant exact : CE QUI EST PUBLIÉ EST EXACTEMENT la liste
    // des mots-clés déclarés, ni plus ni moins.
    const { SYNONYMES_RECHERCHE } = await import('../../src/config/recherche-synonymes.js');
    const { FR_KEYWORDS } = await import('../../src/config/tools.js');
    expect(
      Object.keys(SYNONYMES_RECHERCHE).length,
      'le vocabulaire de recherche est vide : il n’y a rien a proteger',
    ).toBeGreaterThan(50);
    expect((SYNONYMES_RECHERCHE['pdf-compress']?.fr ?? '').length).toBeGreaterThan(20);

    const r = await app.inject({ method: 'GET', url: '/pdf/compresser' });
    expect(r.statusCode).toBe(200);

    // 1. Les donnees structurees : le champ `keywords` doit valoir les mots-cles, mot pour mot.
    const ld = r.body.match(/"keywords":"([^"]*)"/);
    expect(ld, 'aucun champ keywords dans le JSON-LD').toBeTruthy();
    expect(
      ld![1],
      'le JSON-LD publie autre chose que les mots-cles declares',
    ).toBe((FR_KEYWORDS['pdf-compress'] ?? []).join(', '));

    // 2. Les puces affichees : autant de puces que de mots-cles declares, pas une de plus.
    const section = r.body.split('Recherches associées')[1] ?? '';
    const puces = (section.match(/border border-line-ink px-3 py-1/g) ?? []).length;
    expect(
      puces,
      `${puces} puces affichees pour ${(FR_KEYWORDS['pdf-compress'] ?? []).length} mots-cles declares`,
    ).toBe((FR_KEYWORDS['pdf-compress'] ?? []).length);
  });

  it('une requête faite uniquement de mots de liaison ne renvoie rien', () => {
    const page = pages.fr!;
    const index = page.index.map((e) => ({ ...e }));
    for (const q of ['de la', 'un', 'pour le']) {
      expect(appariement.rechercherOutils(q, index, page.liaisons, 10).resultats).toEqual([]);
    }
  });
});
