/**
 * Verifie le JavaScript du tableau de bord AVANT le deploiement.
 *
 * Pourquoi ce script existe : le script du dashboard vit dans une CHAINE de caracteres
 * (`DASH_JS` dans src/routes/admin.routes.ts), servie telle quelle sur /admin/dash.js.
 * TypeScript ne lit jamais l'interieur d'une chaine. Une faute de frappe y compile donc
 * sans un mot, passe les 266 tests, se deploie, et le tableau de bord est blanc en
 * production — la seule page ou personne ne va regarder tout de suite.
 *
 * On fait deux choses :
 *   1. une VRAIE analyse syntaxique du script, via `new Function` (qui compile sans
 *      jamais executer) — echec bloquant ;
 *   2. un recoupement des identifiants : tout `getElementById('x')` devrait trouver un
 *      `id="x"` dans le HTML — simple avertissement, car certains noeuds sont crees
 *      dynamiquement.
 *
 * Usage : node scripts/verifier-dashboard.mjs   (branche sur `npm run build`)
 */
import { readFile } from 'node:fs/promises';

const FICHIER = 'src/routes/admin.routes.ts';
const src = await readFile(FICHIER, 'utf8');

/** Extrait le corps d'un gabarit `const NOM = ` ... ` `, en respectant les echappements. */
function corpsDuGabarit(nom) {
  const decl = `const ${nom} = \``;
  const i = src.indexOf(decl);
  if (i === -1) throw new Error(`${nom} introuvable dans ${FICHIER}`);
  let j = i + decl.length;
  const debut = j;
  for (;;) {
    if (j >= src.length) throw new Error(`gabarit ${nom} non termine`);
    const c = src[j];
    if (c === '\\') { j += 2; continue; }
    if (c === '`') return { texte: src.slice(debut, j), ligneDebut: src.slice(0, i).split('\n').length };
    j += 1;
  }
}

const echecs = [];
const avertissements = [];

// ── 1. analyse syntaxique du script du dashboard ─────────────────────────────
const { texte, ligneDebut } = corpsDuGabarit('DASH_JS');

// Le script est servi tel quel : s'il contenait une interpolation, le texte analyse ici
// ne serait pas celui qui part en production. On refuse plutot que de verifier a cote.
if (/\$\{/.test(texte.replace(/\\\$\{/g, ''))) {
  echecs.push('DASH_JS contient une interpolation ${...} : ce script ne verifie plus le texte reellement servi.');
}

// Le gabarit TypeScript rend ces sequences avant de les servir.
const js = texte.replace(/\\`/g, '`').replace(/\\\$/g, '$').replace(/\\\\/g, '\\');

try {
  // Compile sans executer : c'est exactement l'analyse que fait le navigateur au chargement.
  new Function(js); // eslint-disable-line no-new-func
} catch (err) {
  const m = /position (\d+)/.exec(String(err.message));
  let ou = '';
  if (m) {
    const avant = js.slice(0, Number(m[1]));
    ou = ` (vers la ligne ${ligneDebut + avant.split('\n').length - 1} du fichier)`;
  }
  echecs.push(`DASH_JS ne s'analyse pas${ou} : ${err.message}`);
}

// ── 2. recoupement des identifiants ──────────────────────────────────────────
const demandes = new Set([...js.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]));
const declares = new Set([...src.matchAll(/\bid=["']?([A-Za-z][\w-]*)["'\s>]/g)].map((m) => m[1]));
for (const m of js.matchAll(/\.id\s*=\s*'([^']+)'/g)) declares.add(m[1]); // crees en JS
const manquants = [...demandes].filter((x) => !declares.has(x));
if (manquants.length) {
  avertissements.push(`identifiant(s) demande(s) mais introuvable(s) dans le HTML : ${manquants.join(', ')}`);
}

// ── verdict ──────────────────────────────────────────────────────────────────
for (const a of avertissements) console.warn(`  [dashboard] avertissement : ${a}`);
if (echecs.length) {
  for (const e of echecs) console.error(`  [dashboard] ECHEC : ${e}`);
  process.exit(1);
}
console.log(`  [dashboard] script verifie : ${js.length} caracteres, syntaxe valide, ${demandes.size} identifiants recoupes.`);
