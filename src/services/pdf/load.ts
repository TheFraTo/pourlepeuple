import { readFile, open, stat } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import { AppError, MESSAGE_FICHIER_VIDE } from '../../utils/errors.js';

/*
 * À n'utiliser que dans le processus à part : le reste du site passe par `apart.ts`.
 */

/**
 * Message unique pour un PDF protege par mot de passe.
 *
 * Il NOMME la solution : le site a un outil « Deverrouiller un PDF ». Avant ce
 * correctif, ces cas produisaient « Erreur interne du serveur » sur 13 outils.
 */
export const PDF_PROTEGE = 'Ce PDF est protégé par un mot de passe. Utilisez d’abord l’outil '
  + '« Déverrouiller un PDF », puis relancez cette opération.';

/** Pages et groupes de pages, au plus. */
const MAX_NOEUDS = 100_000;

/** Un groupe de pages cité deux fois par le précédent, sur quarante étages, fait mille milliards de pages. */
function refuserPagesSansFin(doc: PDFDocument): void {
  let noeuds = 0;
  try {
    doc.catalog.Pages().traverse(() => {
      noeuds += 1;
      if (noeuds > MAX_NOEUDS) throw new RangeError();
    });
  } catch (e) {
    // `RangeError` aussi pour un groupe qui se contient lui-même : la pile déborde.
    if (e instanceof RangeError) throw new AppError('Ce PDF contient trop de pages pour notre serveur. Divisez-le en plusieurs fichiers.', 413);
    // Arbre abîmé : l'outil échouera ou s'en passera, comme avant.
  }
}

/**
 * Charge un PDF depuis le disque. 422 si invalide OU protege par mot de passe.
 *
 * `ignoreEncryption: true` est conserve pour que `load()` n'explose pas, mais on teste
 * ENSUITE `isEncrypted`. Sans ce test, le chargement reussissait et l'echec survenait
 * bien plus tard, au premier acces aux pages — pdf-lib lit l'arbre des pages
 * paresseusement — c'est-a-dire HORS de ce try/catch. Le filet 422 existait donc mais
 * ne se declenchait jamais, et le visiteur recevait une 500 opaque.
 */
export async function loadPdf(inputPath: string): Promise<PDFDocument> {
  // Avant pdf-lib : vide, le fichier recevrait « n'est pas un PDF valide », ce qui est
  // exact mais n'aide personne — le visiteur croit envoyer un vrai PDF.
  if ((await stat(inputPath)).size === 0) throw new AppError(MESSAGE_FICHIER_VIDE, 422);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(await readFile(inputPath), { ignoreEncryption: true });
  } catch {
    throw new AppError("Le fichier fourni n'est pas un PDF valide.", 422);
  }
  if (doc.isEncrypted) throw new AppError(PDF_PROTEGE, 422);
  refuserPagesSansFin(doc);
  return doc;
}

/**
 * Valide qu'un PDF est exploitable AVANT de le confier a un binaire externe.
 *
 * Ghostscript ne peut pas servir de garde-fou : sur un PDF protege il affiche
 * « No pages will be processed » puis SORT AVEC LE CODE 0, en ecrivant un PDF-souche.
 * Rien ne distingue donc l'echec d'un succes cote appelant — mesure : compresser un
 * PDF protege de 3 pages rendait un PDF d'une page vide, en 200, sans un mot.
 *
 * On valide donc avec pdf-lib en amont, ou l'erreur est explicite.
 */
export async function verifierPdfExploitable(inputPath: string): Promise<void> {
  await loadPdf(inputPath);
}

const PDF_DIMENSIONS = 'Ce PDF est abîmé : la taille d’une de ses pages est illisible. Utilisez d’abord l’outil « Réparer un PDF ».';

/** Au-delà, une page transformée en image ne tient plus en mémoire. */
const MAX_PIXELS_PAGE = 100_000_000;
/** Environ 80 pages A4 à 600 points par pouce. */
const MAX_PIXELS_TOTAL = 3_000_000_000;

/**
 * Refuse un PDF trop coûteux à transformer en images, AVANT de lancer Ghostscript.
 *
 * Un fichier de quelques kilo-octets peut contenir des milliers de pages, ou une seule page de
 * plusieurs mètres : son poids ne dit rien du travail demandé.
 *
 * Un PDF trafiqué peut montrer une page à pdf-lib et une autre à Ghostscript. Ce contrôle ne le
 * voit pas : le délai de Ghostscript et la limite de pixels de `SHARP_INPUT` bornent ce cas.
 */
export async function verifierPdfRendu(inputPath: string, ppp: number, maxPages: number): Promise<void> {
  const pages = (await loadPdf(inputPath)).getPages();
  if (pages.length > maxPages) {
    throw new AppError(
      `Document trop long : ${pages.length} pages (maximum ${maxPages}). Divisez-le d’abord avec « Diviser un PDF ».`,
      413,
    );
  }
  let total = 0;
  for (const page of pages) {
    let unite: number;
    let width: number;
    let height: number;
    try {
      unite = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
      ({ width, height } = page.getSize());
    } catch {
      throw new AppError(PDF_DIMENSIONS, 422);
    }
    const pixels = Math.abs(width * height) * ((Math.max(unite, 1) * ppp) / 72) ** 2;
    total += pixels;
    if (!(pixels <= MAX_PIXELS_PAGE && total <= MAX_PIXELS_TOTAL)) {
      throw new AppError('Pages trop grandes à cette finesse. Choisissez une finesse plus basse, ou divisez le document.', 413);
    }
  }
}

/**
 * Nombre de pages d'un PDF, ou null s'il est illisible. Ne lève jamais.
 */
async function compterPages(chemin: string): Promise<number | null> {
  try {
    const doc = await PDFDocument.load(await readFile(chemin), { ignoreEncryption: true });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

/**
 * Vérifie APRÈS coup qu'un traitement censé conserver les pages ne les a pas perdues.
 *
 * Le contrôle d'entrée ne suffit pas : une table
 * de références détruite passe `loadPdf` sans broncher — pdf-lib la lit très bien — puis
 * Ghostscript affiche « Couldn't initialise file » et « No pages will be processed », SORT
 * EN CODE 0, et écrit une souche d'une page vide. Trois outils rendaient ainsi un document
 * blanc en « succès » : compresser, convertir en PDF/A, et réparer.
 *
 * Mesuré : 3 pages porteuses de texte en entrée, 1 page au flux de contenu vide en sortie.
 * Un visiteur qui avait supprimé son original perdait son document — et sur PDF/A, un
 * archivage vide ne se découvre que des années plus tard.
 *
 * On ne compare donc pas des octets mais des PAGES : c'est la seule mesure qui distingue une
 * compression efficace d'une amputation. À n'utiliser QUE sur les traitements qui doivent
 * conserver le compte — jamais sur diviser, extraire ou assembler.
 */
export async function verifierPagesConservees(
  entree: string,
  sortie: string,
  // « Réparer » ne peut évidemment pas renvoyer vers lui-même : il lui faut sa propre issue.
  conseil = 'Utilisez d’abord l’outil « Réparer un PDF », puis relancez cette opération.',
): Promise<void> {
  const avant = await compterPages(entree);
  const apres = await compterPages(sortie);

  // Entrée illisible pour pdf-lib : on n'a aucune référence, on ne peut rien affirmer.
  if (avant === null || avant === 0) return;

  if (apres === null || apres < avant) {
    throw new AppError(
      `Ce PDF est trop endommagé pour être traité : ${avant} page(s) en entrée, `
      + `${apres === null ? 'aucune page lisible' : `${apres} page(s)`} en sortie. ${conseil}`,
      422,
    );
  }
}

/**
 * Contrôle d'ENTRÉE minimal, sans analyser le document : vide, ou pas un PDF du tout.
 *
 * Pour les outils qui confient le PDF à un binaire plus tolérant que pdf-lib. « PDF en Word »
 * en est l'exemple : LibreOffice ouvre sans difficulté un PDF protégé seulement contre la
 * MODIFICATION, que `loadPdf` refuserait (pdf-lib voit le chiffrement, pas sa nature). Le
 * valider avec pdf-lib aurait donc fait refuser des documents qui se convertissaient très bien.
 *
 * On ne lit que les 1 024 premiers octets : la norme y autorise l'en-tête `%PDF-`, et un
 * fichier de 100 Mo n'est pas chargé en mémoire hors de la file lourde pour si peu.
 */
export async function verifierEnTetePdf(inputPath: string): Promise<void> {
  const fichier = await open(inputPath, 'r');
  try {
    const { buffer, bytesRead } = await fichier.read(Buffer.alloc(1024), 0, 1024, 0);
    if (bytesRead === 0) throw new AppError(MESSAGE_FICHIER_VIDE, 422);
    if (!buffer.subarray(0, bytesRead).includes('%PDF-')) {
      throw new AppError("Le fichier fourni n'est pas un PDF valide.", 422);
    }
  } finally {
    await fichier.close();
  }
}

/**
 * Vrai si le PDF porte un chiffrement. À n'appeler qu'APRÈS l'échec d'un binaire externe,
 * pour expliquer cet échec : appelé en amont, il ferait refuser les PDF protégés contre la
 * seule modification, que ces binaires savent ouvrir. Ne lève jamais.
 */
export async function estPdfChiffre(inputPath: string): Promise<boolean> {
  try {
    return (await PDFDocument.load(await readFile(inputPath), { ignoreEncryption: true })).isEncrypted;
  } catch {
    return false;
  }
}

/**
 * Refuse UNIQUEMENT un PDF protege, sans juger de sa validite par ailleurs.
 *
 * Pour « Reparer un PDF », dont le travail est precisement d'accepter un fichier abime :
 * le rejeter parce qu'il est mal forme reviendrait a supprimer l'outil. Mais un PDF
 * chiffre, lui, ne se repare pas — Ghostscript n'en lira aucune page.
 */
export async function refuserSiProtege(inputPath: string): Promise<void> {
  // Un fichier vide n'est pas « abîmé » : il n'y a rien à réparer.
  if ((await stat(inputPath)).size === 0) throw new AppError(MESSAGE_FICHIER_VIDE, 422);
  try {
    const doc = await PDFDocument.load(await readFile(inputPath), { ignoreEncryption: true });
    if (doc.isEncrypted) throw new AppError(PDF_PROTEGE, 422);
    refuserPagesSansFin(doc);
  } catch (e) {
    if (e instanceof AppError) throw e;
    /* illisible pour pdf-lib : c'est justement le cas que « Reparer » doit tenter */
  }
}
