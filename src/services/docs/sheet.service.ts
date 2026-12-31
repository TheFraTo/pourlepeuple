import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { produireApart } from '../../utils/processus.js';

const ECHEC = 'Ce tableur est trop volumineux ou trop complexe pour notre serveur. Divisez-le en plusieurs fichiers.';

/** Convertit dans un processus à part : voir `src/workers/tableur.ts`. */
const convertir = (travail: string, entree: string, nom: string): Promise<string> => (
  runHeavy(() => produireApart('tableur', travail, [entree], nom, {
    memoireMo: 1200,
    delaiMs: 120_000,
    echec: new AppError(ECHEC, 413),
  }))
);

/** CSV → Excel (.xlsx). */
export const csvToExcel = (entree: string): Promise<string> => convertir('csv-xlsx', entree, 'tableur.xlsx');

/** Excel (.xlsx) → JSON (tableau d'objets, première ligne = en-têtes). */
export const excelToJson = (entree: string): Promise<string> => convertir('xlsx-json', entree, 'donnees.json');

/** JSON (tableau d'objets) → Excel (.xlsx). */
export const jsonToExcel = (entree: string): Promise<string> => convertir('json-xlsx', entree, 'tableur.xlsx');
