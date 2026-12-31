import { readFile } from 'node:fs/promises';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { produireApart } from '../../utils/processus.js';
import { safeUnlink } from '../../utils/tmp.js';

export interface CountResult {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  lines: number;
  paragraphs: number;
}

/** Travaille dans un processus à part : voir `src/workers/texte.ts`. */
export const traiterTexte = (travail: string, args: string[], nom: string): Promise<string> => (
  runHeavy(() => produireApart('texte', travail, args, nom, {
    memoireMo: 1200,
    delaiMs: 60_000,
    echec: new AppError('Ce texte est trop volumineux pour notre serveur. Divisez-le en plusieurs fichiers.', 413),
  }))
);

/** Statistiques d'un texte : caractères, mots, lignes, paragraphes. */
export async function countTextData(inputPath: string): Promise<CountResult> {
  const resultat = await traiterTexte('compter', [inputPath], 'compte.json');
  try {
    return JSON.parse(await readFile(resultat, 'utf8')) as CountResult;
  } finally {
    await safeUnlink(resultat);
  }
}

/** Change la casse d'un texte (MAJUSCULES, minuscules, Titre, Phrase). */
export const changeCaseText = (inputPath: string, mode: string): Promise<string> => traiterTexte('casse', [inputPath, mode], 'texte.txt');

/** Compare deux textes ligne à ligne et rend un rapport lisible. */
export const diffTexts = (pathA: string, pathB: string): Promise<string> => traiterTexte('comparer', [pathA, pathB], 'diff.txt');
