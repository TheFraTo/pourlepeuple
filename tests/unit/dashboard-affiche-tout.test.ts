import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { metricsSnapshot } from '../../src/services/metrics/metrics.service.js';

/**
 * LE DEFAUT QUE CE TEST EMPECHE DE REVENIR.
 *
 * La « vague 2 » a ajoute quatre mesures — langues, heures, codes HTTP des humains,
 * ressources servies. Elles etaient calculees a chaque requete, persistees sur le disque,
 * exposees dans le snapshot… et rendues NULLE PART. Personne ne s'en est apercu pendant
 * des semaines, parce que rien ne reliait « ce que le serveur mesure » a « ce que l'ecran
 * montre ».
 *
 * Les tests existants couvrent la collecte (les compteurs montent) et la persistance (le
 * fichier survit). Aucun ne couvrait le dernier maillon. Le verificateur de syntaxe
 * (scripts/verifier-dashboard.mjs) ne pouvait pas aider non plus : un script parfaitement
 * valide peut parfaitement ignorer la moitie de ses donnees.
 *
 * Ce test ferme la boucle : toute cle de premier niveau du snapshot doit etre lue quelque
 * part par le script du tableau de bord. Ajouter une mesure sans l'afficher casse le test.
 *
 * Il reste volontairement GROSSIER : il verifie la presence du nom, pas la justesse du
 * rendu. Un test de rendu reel demanderait un DOM (jsdom ou happy-dom), donc une
 * dependance de plus. Ce compromis est assume : ce test attrape la classe de defaut qui
 * s'est reellement produite, pour zero dependance.
 */

/**
 * Cles qui n'ont deliberement pas vocation a etre affichees telles quelles.
 * Toute entree ici doit porter sa raison — sans quoi la liste devient le tapis sous
 * lequel on glisse les oublis, et le test ne sert plus a rien.
 */
const NON_AFFICHEES: Record<string, string> = {
  generatedAt: "horodatage du snapshot, sert au debogage du flux, pas a l'affichage",
};

const extraireScriptDashboard = (source: string): string => {
  const marqueur = 'DASH_JS = `';
  const debut = source.indexOf(marqueur);
  if (debut === -1) throw new Error('DASH_JS introuvable dans admin.routes.ts');
  const apres = debut + marqueur.length;
  // On s'arrete au premier backtick non echappe : c'est la fin du gabarit.
  let i = apres;
  for (;;) {
    if (i >= source.length) throw new Error('gabarit DASH_JS non termine');
    const c = source[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') break;
    i += 1;
  }
  return source.slice(apres, i);
};

describe('tableau de bord — tout ce qui est mesure est affiche', () => {
  it('chaque cle du snapshot est lue par le script du tableau de bord', async () => {
    const source = await readFile('src/routes/admin.routes.ts', 'utf8');
    const script = extraireScriptDashboard(source);
    const snapshot = metricsSnapshot() as unknown as Record<string, unknown>;

    const cles = Object.keys(snapshot);
    expect(cles.length).toBeGreaterThan(10); // garde-fou : le snapshot n'est pas vide

    // On cherche « d.cle » et NON « cle » seule. Chercher le nom nu revient a confondre
    // « la mesure est lue » avec « ces lettres apparaissent quelque part » : le libelle
    // « Ressources & visiteurs qui reviennent » contient deja la sous-chaine « sources »,
    // et couvrait donc d.sources sans rien prouver. Le snapshot arrive dans le script sous
    // le nom `d`, et les 21 cles affichees s'y lisent toutes sous la forme « d.cle » —
    // verifie une par une. Une future mesure dont le nom serait une sous-chaine du script
    // ne passera plus en fraude.
    const oubliees = cles.filter(
      (k) => !(k in NON_AFFICHEES) && !script.includes(`d.${k}`),
    );

    expect(
      oubliees,
      'Ces mesures sont collectees et persistees, mais le tableau de bord ne les lit '
      + 'nulle part : ' + oubliees.join(', ') + '. Soit on les affiche, soit on les '
      + 'declare dans NON_AFFICHEES avec la raison.',
    ).toEqual([]);
  });

  it('les quatre mesures de la vague 2 sont bien branchees', async () => {
    const source = await readFile('src/routes/admin.routes.ts', 'utf8');
    const script = extraireScriptDashboard(source);

    // Ce sont precisement celles qui manquaient. On les nomme une a une plutot que de
    // se reposer sur le test generique : si quelqu'un les retire, le message doit dire
    // lesquelles.
    for (const cle of ['locales', 'hours', 'statusHumains', 'assets']) {
      expect(script, `la mesure « ${cle} » a disparu du tableau de bord`).toContain(`d.${cle}`);
    }
  });

  it('chaque identifiant lu par le script existe, dans le HTML ou cree par le script', async () => {
    const source = await readFile('src/routes/admin.routes.ts', 'utf8');
    const script = extraireScriptDashboard(source);

    // getElementById('x') et querySelector('#x tbody') doivent trouver leur id="x".
    const lus = new Set<string>();
    for (const m of script.matchAll(/getElementById\('([^']+)'\)/g)) lus.add(m[1]);
    for (const m of script.matchAll(/querySelector\('#([A-Za-z0-9_-]+)/g)) lus.add(m[1]);

    expect(lus.size).toBeGreaterThan(10);

    // Deux panneaux — le bouton des signalements et le bandeau de persistance — ne sont
    // PAS dans le HTML : le script les cree a la volee quand il en a besoin, parce qu'ils
    // n'ont de sens que dans certains etats. Un `x.id = 'y'` vaut donc declaration.
    const crees = new Set<string>();
    for (const m of script.matchAll(/\.id\s*=\s*'([^']+)'/g)) crees.add(m[1]);

    const absents = [...lus].filter(
      (id) => !source.includes('id="' + id + '"') && !crees.has(id),
    );
    expect(
      absents,
      'Le script cible des identifiants qui n\'existent ni dans le HTML ni parmi les '
      + 'noeuds qu\'il cree : ' + absents.join(', '),
    ).toEqual([]);
  });
});
