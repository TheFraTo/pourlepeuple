import { open } from 'node:fs/promises';
import { run, isBinaryAvailable } from '../../utils/exec.js';
import { bubblewrapDisponible, isolerCompletement, repertoiresDeTravail } from '../../utils/isolation.js';
import { config } from '../../config/env.js';
import { outputPath, safeUnlink } from '../../utils/tmp.js';
import { retoucherEntreeZip } from '../../utils/zip.js';
import { AppError } from '../../utils/errors.js';
import { officeToPdf } from '../pdf/office-to-pdf.service.js';

let pandocOk: boolean | null = null;
export async function ensurePandoc(): Promise<string> {
  if (pandocOk === null) pandocOk = await isBinaryAvailable(config.pandoc.bin);
  if (!pandocOk) throw new AppError('Conversion de documents indisponible (pandoc non installé sur le serveur).', 503);
  return config.pandoc.bin;
}

/** Formats de sortie pandoc autorisés (extension + args éventuels). */
export const PANDOC_TARGETS: Record<string, { ext: string; args: string[] }> = {
  html: { ext: 'html', args: ['-s'] },
  docx: { ext: 'docx', args: [] },
  odt: { ext: 'odt', args: [] },
  rtf: { ext: 'rtf', args: ['-s'] },
  epub: { ext: 'epub', args: [] },
  md: { ext: 'md', args: [] },
  txt: { ext: 'txt', args: ['-t', 'plain'] },
};

/** Titre « # … » d'une ligne Markdown. Pas d'expression à retours arrière : voir `titreDuTexte`. */
function titreMarkdown(ligne: string): string {
  const debut = /^ {0,3}#[ \t]/.exec(ligne);
  if (!debut) return '';
  const texte = ligne.slice(debut[0].length).trim();
  let fin = texte.length;
  while (fin > 0 && texte[fin - 1] === '#') fin -= 1;
  return texte.slice(0, fin);
}

/**
 * Titre lu dans le début d'un document.
 *
 * Le texte vient du visiteur et ce calcul tourne dans le processus du site : une expression
 * régulière qui revient en arrière y figerait toutes les pages. On découpe donc à la main.
 */
export function titreDuTexte(debut: string): string {
  let brut = '';
  for (const ligne of debut.split(/\r\n|\r|\n/)) {
    brut = titreMarkdown(ligne);
    if (brut) break;
  }
  if (!brut) {
    const bas = debut.toLowerCase();
    const h1 = /<h1[\s>]/.exec(bas)?.index ?? -1;
    const ouverture = h1 < 0 ? -1 : bas.indexOf('>', h1);
    const fermeture = ouverture < 0 ? -1 : bas.indexOf('</h1>', ouverture);
    if (fermeture >= 0) brut = debut.slice(ouverture + 1, fermeture);
  }
  // Un titre est une ligne, pas un paragraphe. On borne avant de retirer les balises.
  const titre = brut.slice(0, 500).replace(/<[^<>]*>/g, '').replace(/\s+/g, ' ').trim();
  return titre.slice(0, 120) || 'Document';
}

/**
 * Titre du document, lu dans son premier titre de niveau 1.
 *
 * Sans cette métadonnée, pandoc se rabat sur le NOM DU FICHIER — c'est-à-dire, ici, sur
 * l'identifiant interne du fichier temporaire du serveur. Mesuré : le HTML produit
 * s'intitulait « fffc0f6b-e72d-4bb3-8b91-62232095b654__doc », ce que le navigateur du
 * visiteur affiche dans son onglet et qu'il publierait tel quel. L'EPUB, lui, n'avait
 * simplement pas de titre : toute liseuse affiche « UNTITLED ».
 *
 * On ne lit que le début du fichier : un titre au-delà de quelques kilo-octets n'en est
 * pas un, et l'entrée peut peser jusqu'à 100 Mo.
 */
async function titreDuDocument(inputPath: string): Promise<string> {
  const fh = await open(inputPath, 'r');
  try {
    const tampon = Buffer.alloc(8192);
    const { bytesRead } = await fh.read(tampon, 0, tampon.length, 0);
    const debut = tampon.subarray(0, bytesRead).toString('utf8');
    return titreDuTexte(debut);
  } catch {
    return 'Document';
  } finally {
    await fh.close();
  }
}

/**
 * pandoc va RÉELLEMENT chercher les ressources référencées dans le document : une image
 * distante est téléchargée, un chemin local est lu et incorporé. Sur des documents déposés
 * par des visiteurs, c'est un SSRF et une lecture de fichiers arbitraire — vérifié avec un
 * serveur d'écoute, la requête part bel et bien.
 *
 * `--sandbox` était la parade, mais il est inutilisable sur pandoc 3.1.3 : sous ce drapeau,
 * pandoc lit les gabarits compilés dans son binaire avec un préfixe doublé (« data/data/… »),
 * ce qui casse tous les formats embarquant des fichiers de données — docx, odt et epub, soit
 * quatre pages d'outils mortes. Aucun `--data-dir` ne corrige ce défaut, la piste a été testée.
 *
 * On isole donc au niveau du noyau plutôt que par un drapeau applicatif : bubblewrap retire
 * à la fois le réseau et la vue du système de fichiers. Mesuré sur neuf vecteurs d'attaque
 * (http://, //, HtTp://, file://, chemin absolu, chemin relatif, <img src>, définition de
 * référence, url() de style) : aucune ressource incorporée, là où l'absence d'isolation
 * laissait passer jusqu'à +401 octets. Surcoût : 81 ms.
 *
 * Le repli, si bubblewrap manque, est de remettre `--sandbox` : les trois formats resteront
 * cassés, mais la faille ne sera jamais rouverte.
 */
async function runPandoc(inputPath: string, targetExt: string, args: string[]): Promise<string> {
  const pandoc = await ensurePandoc();
  const out = outputPath(`document.${targetExt}`);
  const isole = await bubblewrapDisponible();
  // La langue par défaut est celle du site. Un document qui en déclare une autre dans son
  // en-tête YAML garde la sienne : pandoc donne la priorité aux métadonnées du document.
  // Ce qu'on remplace, c'est « C » — la locale POSIX, qui n'est pas un code de langue et
  // que les liseuses utilisent pourtant pour la césure et la synthèse vocale.
  const meta = ['--metadata', `title=${await titreDuDocument(inputPath)}`, '--metadata', 'lang=fr'];
  // pandoc déduit le format source de l'extension du fichier d'entrée.
  const base = [...(isole ? [] : ['--sandbox']), ...meta, inputPath, ...args, '-o', out];
  const cmd = isole
    ? await isolerCompletement({ bin: pandoc, args: base }, repertoiresDeTravail())
    : { bin: pandoc, args: base };
  await run(cmd.bin, cmd.args, { timeoutMs: 120_000 });
  return out;
}

export const mdToDocx = (p: string): Promise<string> => runPandoc(p, 'docx', []);
export const mdToEpub = (p: string): Promise<string> => runPandoc(p, 'epub', []);
export const mdToHtml = (p: string): Promise<string> => runPandoc(p, 'html', ['-s']);

/** A4 en twips (1/1440 de pouce) : 210 × 297 mm. */
const A4_TWIPS = { largeur: 11906, hauteur: 16838 };

/**
 * Fait déclarer l'A4 au document Word intermédiaire.
 *
 * pandoc ne déclare AUCUNE taille de page : son `word/document.xml` finit par un
 * `<w:sectPr />` vide, et son gabarit de référence par défaut n'en dit pas davantage.
 * Un lecteur applique alors son propre défaut — ce qui convient parfaitement au docx que
 * le visiteur télécharge, puisqu'il s'adapte à sa configuration, mais pas ici : le
 * « lecteur » est LibreOffice sur notre serveur, dont la locale est « C », et qui choisit
 * donc le format américain Letter. Mesuré : 612 × 792 points, c'est-à-dire
 * 216 × 279 mm, sur un site francophone dont les visiteurs impriment sur de l'A4.
 *
 * On ne touche qu'au fichier INTERMÉDIAIRE, jamais au docx livré au visiteur.
 */
async function forcerA4(cheminDocx: string): Promise<void> {
  const pgSz = `<w:pgSz w:w="${A4_TWIPS.largeur}" w:h="${A4_TWIPS.hauteur}" />`;
  const fait = await retoucherEntreeZip(cheminDocx, 'word/document.xml', (xml) => {
    // Le seul cas que pandoc produit : une section entièrement vide. On la remplace, ce qui
    // place `<w:pgSz>` exactement là où le schéma l'attend.
    if (/<w:sectPr\s*\/>/.test(xml)) return xml.replace(/<w:sectPr\s*\/>/, `<w:sectPr>${pgSz}</w:sectPr>`);
    // Si une taille est déjà déclarée, on la REMPLACE au lieu de renoncer : le fichier est
    // notre propre sortie intermédiaire, pas le document du visiteur, et une taille Letter
    // qu'une future version de pandoc se mettrait à écrire ferait revenir le défaut.
    const dejaLa = /<w:pgSz\b[^>]*?(?:\/>|><\/w:pgSz>)/;
    if (dejaLa.test(xml)) return xml.replace(dejaLa, pgSz);
    // Une section non vide et sans taille : insérer au petit bonheur violerait l'ordre imposé
    // aux enfants de `w:sectPr` (type, puis pgSz, puis pgMar…). On préfère ne rien faire.
    return xml;
  });
  // Le silence est le vrai danger : sans ce signal, un changement de pandoc rendrait le
  // correctif inopérant sans que rien ne le dise, et l'A4 redeviendrait du Letter.
  // eslint-disable-next-line no-console
  if (!fait) console.warn('[pandoc.service] format A4 non appliqué : la sortie pandoc a changé de forme');
}

/** Markdown → PDF : pandoc → .docx, puis LibreOffice .docx → PDF (moteurs déjà présents). */
export async function mdToPdf(inputPath: string): Promise<string> {
  const docx = await runPandoc(inputPath, 'docx', []);
  try {
    await forcerA4(docx);
    return await officeToPdf(docx, 'document.docx');
  } finally {
    await safeUnlink(docx);
  }
}

/** Conversion générique : le format cible est choisi parmi PANDOC_TARGETS. */
export async function convertDocument(inputPath: string, target: string): Promise<{ path: string; ext: string }> {
  const t = PANDOC_TARGETS[target];
  if (!t) throw new AppError(`Format cible non pris en charge : "${target}".`, 400);
  const out = await runPandoc(inputPath, t.ext, t.args);
  return { path: out, ext: t.ext };
}
