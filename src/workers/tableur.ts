import { createReadStream, createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { open, readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { AppError } from '../utils/errors.js';
import { lancerTravaux } from '../utils/processus.js';
import { parcourirZip, recomposerZip } from '../utils/zip.js';

/**
 * Conversions de tableurs, lancées dans leur propre processus par `sheet.service.ts`.
 *
 * Usage : tableur <csv-xlsx|xlsx-json|json-xlsx> <sortie> <entrée>
 *
 * ExcelJS charge tout en mémoire, près de 2 Ko par cellule. Les plafonds ci-dessous sont vérifiés
 * AVANT ce chargement, pour expliquer le refus. Ils ne voient pas tout : c'est le processus à
 * part, avec sa mémoire et son délai limités, qui protège le site.
 */
const SHEET_MAX_ROWS = 100_000;
const SHEET_MAX_CELLS = 500_000;
/** Une cellule ordinaire d'un .xlsx prend quatre balises, deux ouvrantes et deux fermantes. */
const XLSX_MAX_BALISES = 6 * SHEET_MAX_CELLS;
const XLSX_MAX_OCTETS = 100 * 1024 * 1024;
/** Une valeur JSON coûte une virgule, une accolade ou un crochet ouvrant. */
const JSON_MAX_VALEURS = 4 * SHEET_MAX_CELLS;
/** Les noms de colonnes sont répétés à chaque ligne : le JSON peut dépasser de loin le classeur. */
const JSON_MAX_OCTETS = 100 * 1024 * 1024;

const tropDeLignes = (): AppError => new AppError(`Feuille trop volumineuse (maximum ${SHEET_MAX_ROWS} lignes).`, 413);
const tropDeCellules = (): AppError => new AppError(`Tableur trop volumineux (maximum ${SHEET_MAX_CELLS} cellules).`, 413);

/** Compte, octet par octet, ceux qui figurent dans `cherches`. */
function compter(morceau: Buffer, cherches: string): number {
  let n = 0;
  for (const octet of Buffer.from(cherches, 'latin1')) {
    for (let i = morceau.indexOf(octet); i >= 0; i = morceau.indexOf(octet, i + 1)) n += 1;
  }
  return n;
}

async function verifierCsv(chemin: string, separateur: string): Promise<void> {
  let sauts = 0;
  let retours = 0;
  let separateurs = 0;
  for await (const m of createReadStream(chemin) as AsyncIterable<Buffer>) {
    sauts += compter(m, '\n');
    retours += compter(m, '\r');
    separateurs += compter(m, separateur);
    // Une ligne finit par \n, \r ou les deux.
    const lignes = Math.max(sauts, retours);
    const cellules = lignes + separateurs;
    if (lignes > SHEET_MAX_ROWS + 1) throw tropDeLignes();
    if (cellules > SHEET_MAX_CELLS) throw tropDeCellules();
  }
}

/** Vérifie un classeur, et rend une archive qui ne contient que ce qui a été vérifié. */
async function verifierXlsx(chemin: string): Promise<Buffer> {
  let octets = 0;
  let balises = 0;
  const archive = await readFile(chemin);
  await parcourirZip(archive, (m) => {
    octets += m.length;
    balises += compter(m, '<');
    if (octets > XLSX_MAX_OCTETS || balises > XLSX_MAX_BALISES) throw tropDeCellules();
  });
  return recomposerZip(archive);
}

async function verifierJson(chemin: string): Promise<void> {
  let valeurs = 0;
  for await (const m of createReadStream(chemin) as AsyncIterable<Buffer>) {
    valeurs += compter(m, ',{[');
    if (valeurs > JSON_MAX_VALEURS) throw tropDeCellules();
  }
}

/**
 * Devine le séparateur d'un CSV.
 *
 * Excel exporte en point-virgule dans toutes les locales où la virgule est le séparateur
 * décimal — français, allemand, espagnol, italien, portugais — donc pour la majorité des
 * visiteurs de ce site. Supposer la virgule y faisait tomber la ligne entière dans une seule
 * cellule, et coupait en prime les décimales : « 1,50 » devenait deux cellules.
 *
 * On ne retient pas le caractère le PLUS FRÉQUENT — une virgule décimale est fréquente sans
 * être un séparateur — mais celui qui découpe le plus RÉGULIÈREMENT : un vrai séparateur
 * produit le même nombre de colonnes à chaque ligne.
 */
function separateurCsv(debut: string): string {
  const lignes = debut.split(/\r\n|\r|\n/).filter((l) => l.trim()).slice(0, 12);
  if (lignes.length === 0) return ',';

  let meilleur = ',';
  let meilleurScore = -1;
  for (const sep of [';', ',', '\t', '|']) {
    const comptes = lignes.map((l) => l.split(sep).length);
    const colonnes = comptes[0]!;
    if (colonnes < 2) continue;
    // Régularité : combien de lignes ont exactement le même nombre de colonnes que la première.
    const reguliers = comptes.filter((c) => c === colonnes).length;
    // On départage à régularité égale par le nombre de colonnes obtenues.
    const score = reguliers * 1000 + colonnes;
    if (score > meilleurScore) { meilleurScore = score; meilleur = sep; }
  }
  return meilleur;
}

/** CSV → Excel (.xlsx). */
async function csvToExcel(out: string, inputPath: string): Promise<void> {
  const wb = new ExcelJS.Workbook();
  // On ne lit qu'un début de fichier pour la détection : un CSV peut peser jusqu'à 100 Mo,
  // et douze lignes suffisent largement à reconnaître un séparateur.
  const fh = await open(inputPath, 'r');
  let debut = '';
  try {
    const tampon = Buffer.alloc(8192);
    const { bytesRead } = await fh.read(tampon, 0, tampon.length, 0);
    debut = tampon.subarray(0, bytesRead).toString('utf8');
  } finally {
    await fh.close();
  }
  const delimiter = separateurCsv(debut);
  await verifierCsv(inputPath, delimiter);
  await wb.csv.readFile(inputPath, { parserOptions: { delimiter } });
  await wb.xlsx.writeFile(out);
}

/** Excel (.xlsx) → JSON (tableau d'objets, première ligne = en-têtes). */
async function excelToJson(out: string, inputPath: string): Promise<void> {
  const wb = new ExcelJS.Workbook();
  // Un .xlsx est une archive : sur un fichier qui n'en est pas un — texte renommé, PDF,
  // image — la bibliothèque lève une erreur technique qui remontait nue en « Erreur
  // interne du serveur ». Le visiteur croyait le site en panne alors que c'était son
  // fichier. Le message nomme les formats réellement acceptés plutôt que de le laisser
  // deviner.
  try {
    await wb.xlsx.load(await verifierXlsx(inputPath) as unknown as ArrayBuffer);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Ce fichier n’est pas un classeur Excel lisible. Formats acceptés : .xlsx. '
      + 'Si votre fichier est un .csv ou un .xls, convertissez-le d’abord en .xlsx depuis votre tableur.',
      422,
    );
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new AppError('Aucune feuille trouvée dans le classeur.', 422);
  if (ws.actualRowCount > SHEET_MAX_ROWS) throw tropDeLignes();
  // Chaque ligne est lue jusqu'à sa dernière colonne, même vide.
  if (ws.actualRowCount * ws.columnCount > 4 * SHEET_MAX_CELLS) throw tropDeCellules();

  const fichier = createWriteStream(out);
  const headers: string[] = [];
  let octets = 0;
  let premiere = true;
  const ecrire = async (texte: string): Promise<void> => {
    octets += Buffer.byteLength(texte);
    if (octets > JSON_MAX_OCTETS) throw new AppError('Le fichier JSON obtenu serait trop volumineux (maximum 100 Mo).', 413);
    if (!fichier.write(texte)) await once(fichier, 'drain');
  };
  const lignes: ExcelJS.Row[] = [];
  ws.eachRow((row) => { lignes.push(row); });
  await ecrire('[');
  for (const row of lignes) {
    const values = (row.values as unknown[]).slice(1); // exceljs : index 0 vide
    if (row.number === 1) {
      values.forEach((v, i) => { headers[i] = String(v ?? `col${i + 1}`); });
      continue;
    }
    const obj: Record<string, unknown> = {};
    values.forEach((v, i) => { obj[headers[i] ?? `col${i + 1}`] = v ?? null; });
    // Même mise en forme que `JSON.stringify(lignes, null, 2)`, une ligne à la fois.
    await ecrire(`${premiere ? '' : ','}${JSON.stringify([obj], null, 2).slice(1, -2)}`);
    premiere = false;
  }
  await ecrire(premiere ? ']' : '\n]');
  fichier.end();
  await once(fichier, 'finish');
}

/** JSON (tableau d'objets) → Excel (.xlsx). */
async function jsonToExcel(out: string, inputPath: string): Promise<void> {
  await verifierJson(inputPath);
  let data: unknown;
  try {
    data = JSON.parse(await readFile(inputPath, 'utf8'));
  } catch {
    throw new AppError('JSON invalide.', 400);
  }
  if (!Array.isArray(data)) throw new AppError("Le JSON doit être un tableau d'objets.", 400);
  if (data.length > SHEET_MAX_ROWS) throw tropDeLignes();

  // Chaque objet peut apporter ses propres colonnes : c'est le produit qu'il faut borner.
  const colonnes = new Set<string>();
  for (const o of data) {
    if (o && typeof o === 'object') for (const cle of Object.keys(o)) colonnes.add(cle);
    if (colonnes.size * data.length > SHEET_MAX_CELLS) throw tropDeCellules();
  }
  const headers = [...colonnes];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Feuille1');
  ws.addRow(headers);
  for (const obj of data) {
    ws.addRow(headers.map((h) => (obj && typeof obj === 'object' ? (obj as Record<string, unknown>)[h] ?? '' : '')));
  }
  await wb.xlsx.writeFile(out);
}

lancerTravaux({ 'csv-xlsx': csvToExcel, 'xlsx-json': excelToJson, 'json-xlsx': jsonToExcel });
