import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { run } from '../../utils/exec.js';
import { outputPath, safeUnlink } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { ensureGhostscript } from './ghostscript.js';
import { verifierPdfExploitable } from './apart.js';
import { traiterTexte } from '../docs/text.service.js';

/**
 * Message unique du PDF sans texte extractible. Il NOMME l'outil qui résout le cas,
 * exactement comme « Ce PDF est protégé… » nomme « Déverrouiller un PDF » — et comme lui,
 * SANS URL : les adresses des pages sont localisées, un chemin français serait faux pour
 * cinq visiteurs sur six.
 *
 * Le conditionnel « probablement » n'est pas une précaution de style : une page blanche
 * produit exactement la même sortie qu'un scan (mesuré, 0 octet dans les deux cas). On ne
 * peut donc jamais affirmer au visiteur que son document est scanné.
 */
const AUCUN_TEXTE = 'Aucun texte n’a pu être extrait : les pages de ce PDF sont '
  + 'probablement des images (document scanné ou photographié). Utilisez d’abord l’outil '
  + '« OCR — PDF recherchable », puis relancez cette opération.';

/**
 * Message du PDF que Ghostscript n'a pas pu lire du tout — table de références détruite,
 * fichier tronqué. À ne pas confondre avec le PDF scanné : celui-ci se lit très bien, il
 * n'a simplement pas de texte. Envoyer un visiteur vers l'OCR quand son fichier est abîmé
 * le ferait tourner en rond ; on le dirige vers l'outil qui traite réellement son cas.
 */
const PDF_ILLISIBLE = 'Ce PDF est trop endommagé pour que son texte soit extrait. '
  + 'Utilisez d’abord l’outil « Réparer un PDF », puis relancez cette opération.';

/**
 * Une sortie « vide » ne se mesure pas en octets.
 *
 * Mesuré avec Ghostscript 10.07.1 : 0 octet sur un PDF scanné comme sur
 * une page blanche, 12 octets sur une page ne portant que des espaces, et aucun saut de page
 * — alors que d'autres versions en émettent un par page. L'export texte de LibreOffice, lui,
 * rend 0 à 3 octets selon la machine (le seul indicateur d'ordre des octets). Aucun seuil
 * exprimé en octets ne sépare ces cas sans refuser au passage l'extraction légitime d'un
 * unique caractère.
 *
 * NUL et le caractère de remplacement sont retirés eux aussi : ce sont les marques d'un
 * glyphe sans table de correspondance, pas du texte. Les ajouter ne peut refuser aucun
 * document porteur de texte, puisque le prédicat ne tranche que si TOUT disparaît.
 *
 * Écrit en échappements et non en signes littéraux : ces caractères sont invisibles dans un
 * éditeur, et un tiret littéral placé entre deux d'entre eux ouvrirait une plage que
 * personne ne pourrait relire.
 */
export function sansTexte(brut: string): boolean {
  return brut.replace(/[\s\u0000\u200b-\u200d\u2060\ufeff\ufffd]/gu, '') === '';
}

/**
 * La sortie est-elle vide, SANS la charger entièrement en mémoire ?
 *
 * `extractPdfText` ne lisait rien jusqu'ici : il rendait un chemin, que la couche de réponse
 * diffusait en flux. Avec un plafond de téléversement à 100 Mo, lire tout le .txt en chaîne
 * — donc le double en mémoire — sur les deux créneaux lourds simultanés ajouterait des
 * centaines de mégaoctets sur un serveur où la mémoire se compte déjà. Le cas dominant, le
 * scan, se tranche sur la taille : zéro octet, rien à lire.
 */
async function sortieVide(chemin: string): Promise<boolean | 'absente'> {
  // Ghostscript distingue deux échecs, et cette différence est exploitable : sur un PDF
  // SCANNÉ il écrit un fichier VIDE, sur un PDF ABÎMÉ il n'écrit AUCUN fichier — tout en
  // sortant en code 0 dans les deux cas. Sans ce test, le `stat` levait un ENOENT nu qui
  // remontait en « Erreur interne du serveur » : le visiteur croyait le site en panne alors
  // que c'était son fichier.
  let size: number;
  try {
    ({ size } = await stat(chemin));
  } catch {
    return 'absente';
  }
  if (size === 0) return true;
  // Par morceaux : un seul porteur de texte suffit à conclure. Une coupure au milieu d'un
  // caractère donne un caractère de remplacement, que `sansTexte` retire.
  for await (const m of createReadStream(chemin) as AsyncIterable<Buffer>) {
    if (!sansTexte(m.toString('utf8'))) return false;
  }
  return true;
}

/** Extrait le texte d'un PDF (Ghostscript txtwrite) → fichier .txt. */
export async function extractPdfText(inputPath: string): Promise<string> {
  // Ghostscript ne sait pas refuser proprement : il sort en code 0 sur un PDF protege.
  await verifierPdfExploitable(inputPath);
  const gs = await ensureGhostscript();
  const dest = outputPath('texte.txt');
  await run(
    gs,
    ['-sDEVICE=txtwrite', '-dNOPAUSE', '-dQUIET', '-dBATCH', '-dSAFER', `-sOutputFile=${dest}`, inputPath],
    { timeoutMs: 120_000 },
  );

  // Même aveuglement que sur un PDF protégé : rien ne distinguait « ce PDF n'a pas de texte »
  // d'une réussite. Le visiteur recevait 0 octet en code 200 — dans le cas le PLUS courant de
  // cet outil, le document scanné. On supprime la sortie avant de lever : la couche de
  // réponse, seule à purger, ne sera jamais atteinte.
  const etat = await sortieVide(dest);
  if (etat === 'absente') {
    // Rien n'a été produit du tout : le PDF n'a pas pu être lu. Lui répondre « utilisez
    // l'OCR » serait faux et le ferait tourner en rond — c'est « Réparer » qu'il lui faut.
    throw new AppError(PDF_ILLISIBLE, 422);
  }
  if (etat) {
    await safeUnlink(dest);
    throw new AppError(AUCUN_TEXTE, 422);
  }
  return dest;
}

/** Convertit le texte d'un PDF en Markdown (un titre « ## Page N » par page). */
export async function pdfToMarkdown(inputPath: string): Promise<string> {
  const txt = await extractPdfText(inputPath);
  try {
    return await traiterTexte('markdown', [txt], 'document.md');
  } finally {
    await safeUnlink(txt);
  }
}
