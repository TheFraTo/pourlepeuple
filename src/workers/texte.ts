import { open, readFile, writeFile } from 'node:fs/promises';
import { lancerTravaux } from '../utils/processus.js';

/**
 * Outils de texte, lancés dans leur propre processus par `docs/text.service.ts` et
 * `pdf/text.service.ts`. Un fichier de 100 Mo peut contenir cent millions de lignes ou de mots.
 */
const BLANC = /\s/;
const estBlanc = (code: number): boolean => (
  code < 128 ? code === 32 || (code >= 9 && code <= 13) : BLANC.test(String.fromCharCode(code))
);

/** Caractères, mots, lignes et paragraphes, en une passe et sans découper le texte. */
async function compter(sortie: string, entree: string): Promise<void> {
  const texte = await readFile(entree, 'utf8');
  let pleins = 0;
  let mots = 0;
  let sauts = 0;
  let paragraphes = 0;
  let blancs = 0;
  /** Nombre de « \n » dans la suite de blancs en cours. */
  let nouvelles = 2;
  for (let i = 0; i < texte.length; i += 1) {
    const code = texte.charCodeAt(i);
    if (code === 10 || (code === 13 && texte.charCodeAt(i + 1) !== 10)) sauts += 1;
    if (estBlanc(code)) {
      blancs += 1;
      if (code === 10) nouvelles += 1;
      continue;
    }
    if (blancs || pleins === 0) mots += 1;
    if (nouvelles > 1) paragraphes += 1;
    pleins += 1;
    blancs = 0;
    nouvelles = 0;
  }
  // Un saut FINAL termine la dernière ligne, il n'en ouvre pas une nouvelle.
  const lignes = texte.length ? sauts + (/[\r\n]$/.test(texte.slice(-1)) ? 0 : 1) : 0;
  await writeFile(sortie, JSON.stringify({
    characters: texte.length, charactersNoSpaces: pleins, words: mots, lines: lignes, paragraphs: paragraphes,
  }));
}

const TAILLE_MORCEAU = 65_536;

/** Change la casse d'un texte (MAJUSCULES, minuscules, Titre, Phrase). */
async function changerCasse(sortie: string, entree: string, mode: string): Promise<void> {
  const texte = await readFile(entree, 'utf8');
  if (mode === 'upper') return writeFile(sortie, texte.toUpperCase());
  if (mode === 'lower') return writeFile(sortie, texte.toLowerCase());
  if (mode !== 'title' && mode !== 'sentence') return writeFile(sortie, texte);

  const bas = texte.toLowerCase();
  const fichier = await open(sortie, 'w');
  try {
    let majuscule = true;
    let ponctuation = false;
    for (let debut = 0; debut < bas.length;) {
      let fin = Math.min(debut + TAILLE_MORCEAU, bas.length);
      // Ne pas séparer les deux moitiés d'un caractère comme 😀.
      if (fin < bas.length && (bas.charCodeAt(fin - 1) & 0xfc00) === 0xd800) fin += 1;
      let morceau = '';
      let copie = debut;
      for (let i = debut; i < fin; i += 1) {
        if (estBlanc(bas.charCodeAt(i))) {
          if (mode === 'title' || ponctuation) majuscule = true;
          continue;
        }
        if (majuscule) {
          morceau += bas.slice(copie, i) + bas[i]!.toUpperCase();
          copie = i + 1;
          majuscule = false;
        }
        ponctuation = '.!?'.includes(bas[i]!);
      }
      await fichier.write(morceau + bas.slice(copie, fin));
      debut = fin;
    }
  } finally {
    await fichier.close();
  }
}

/** Ligne par ligne : une expression comme `/ +$/gm` rame sur une longue suite d'espaces. */
const sansEspacesFinaux = (texte: string): string => texte.split('\n').map((l) => l.trimEnd()).join('\n');

/** Texte extrait d'un PDF → Markdown, avec un titre « ## Page N » par page. */
async function versMarkdown(sortie: string, entree: string): Promise<void> {
  const md = (await readFile(entree, 'utf8'))
    .split('\f')
    .map((p, i) => {
      const corps = sansEspacesFinaux(p).replace(/\n{3,}/g, '\n\n').trim();
      return corps ? `## Page ${i + 1}\n\n${corps}` : '';
    })
    .filter(Boolean)
    .join('\n\n---\n\n');
  await writeFile(sortie, md ? `${md}\n` : '');
}

/**
 * Plafond de lignes de la comparaison fine.
 *
 * La plus longue sous-séquence commune coûte le PRODUIT des deux longueurs : deux fichiers
 * de 20 000 lignes demanderaient 400 millions de cases, soit plusieurs gigaoctets. On borne
 * donc, et on le DIT au visiteur au lieu de rendre un résultat approximatif en silence.
 */
const DIFF_MAX_LIGNES = 4000;

/**
 * Plus longue sous-séquence commune, en programmation dynamique.
 *
 * Rend, pour chaque ligne, si elle est commune, retirée ou ajoutée. C'est ce qui distingue
 * une vraie comparaison d'un simple test d'appartenance : une ligne DÉPLACÉE apparaît comme
 * retirée à un endroit et ajoutée à un autre, au lieu de disparaître des deux côtés.
 */
function plusLongueSousSequence(a: string[], b: string[]): Array<{ signe: ' ' | '-' | '+'; texte: string }> {
  // Chaque ligne distincte reçoit un numéro : la boucle compare des nombres, et non des millions
  // de fois des lignes qui peuvent être très longues.
  const numeros = new Map<string, number>();
  const numeroter = (lignes: string[]): Int32Array => Int32Array.from(lignes, (l) => {
    let x = numeros.get(l);
    if (x === undefined) { x = numeros.size; numeros.set(l, x); }
    return x;
  });
  const na = numeroter(a);
  const nb = numeroter(b);
  const n = a.length;
  const m = b.length;
  // Une seule matrice d'entiers 32 bits : (n+1)×(m+1) cases, bornées par DIFF_MAX_LIGNES.
  const table = new Int32Array((n + 1) * (m + 1));
  const at = (i: number, j: number): number => table[i * (m + 1) + j]!;

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i * (m + 1) + j] = na[i] === nb[j]
        ? at(i + 1, j + 1) + 1
        : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }

  const sortie: Array<{ signe: ' ' | '-' | '+'; texte: string }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (na[i] === nb[j]) { sortie.push({ signe: ' ', texte: a[i]! }); i += 1; j += 1; }
    else if (at(i + 1, j) >= at(i, j + 1)) { sortie.push({ signe: '-', texte: a[i]! }); i += 1; }
    else { sortie.push({ signe: '+', texte: b[j]! }); j += 1; }
  }
  while (i < n) { sortie.push({ signe: '-', texte: a[i]! }); i += 1; }
  while (j < m) { sortie.push({ signe: '+', texte: b[j]! }); j += 1; }
  return sortie;
}

function nombreDeLignes(texte: string): number {
  let n = 1;
  for (const _ of texte.matchAll(/\r\n|\r|\n/g)) n += 1;
  return n;
}

/** Compare deux textes ligne à ligne et écrit un rapport lisible. */
async function comparer(sortie: string, pathA: string, pathB: string): Promise<void> {
  const texteA = await readFile(pathA, 'utf8');
  const texteB = await readFile(pathB, 'utf8');
  // Compter avant de découper : cent millions de lignes ne tiendraient pas en mémoire.
  const nbLignes = Math.max(nombreDeLignes(texteA), nombreDeLignes(texteB));

  const lignes: string[] = [
    '=== Différences ligne à ligne ===',
    '(- retiré du 1er texte · + ajouté dans le 2e)',
    '',
  ];

  if (nbLignes > DIFF_MAX_LIGNES) {
    lignes.push(
      `(Comparaison fine impossible : ${nbLignes} lignes, `
      + `maximum ${DIFF_MAX_LIGNES}. Découpez vos fichiers pour obtenir un rapport détaillé.)`,
    );
  } else {
    const a = texteA.split(/\r\n|\r|\n/);
    const b = texteB.split(/\r\n|\r|\n/);
    // On retire d'abord le préfixe et le suffixe communs : sur deux versions d'un même
    // document, ils représentent l'essentiel du texte, et les écarter réduit d'autant le
    // coût de la comparaison fine.
    let tete = 0;
    while (tete < a.length && tete < b.length && a[tete] === b[tete]) tete += 1;
    let queue = 0;
    while (queue < a.length - tete && queue < b.length - tete
      && a[a.length - 1 - queue] === b[b.length - 1 - queue]) queue += 1;

    const milieu = plusLongueSousSequence(
      a.slice(tete, a.length - queue),
      b.slice(tete, b.length - queue),
    );

    let numA = tete;
    let numB = tete;
    for (const { signe, texte } of milieu) {
      if (signe === ' ') { numA += 1; numB += 1; continue; }
      if (signe === '-') { numA += 1; lignes.push(`- ${numA}: ${texte}`); }
      else { numB += 1; lignes.push(`+ ${numB}: ${texte}`); }
    }
  }

  if (lignes.length === 3) lignes.push('(Les deux textes sont identiques.)');
  await writeFile(sortie, `${lignes.join('\n')}\n`);
}

lancerTravaux({ compter, casse: changerCasse, comparer, markdown: versMarkdown });
