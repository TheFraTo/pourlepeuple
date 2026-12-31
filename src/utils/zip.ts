import { createWriteStream } from 'node:fs';
import { readFile, rename, unlink } from 'node:fs/promises';
import { createInflateRaw, inflateRawSync } from 'node:zlib';
import archiver from 'archiver';

/**
 * Lecture et réécriture d'archives ZIP.
 *
 * Node n'en sait rien lire nativement, et la seule bibliothèque d'archives du projet
 * (`archiver`) n'écrit que. Or les formats bureautiques modernes SONT des ZIP : la moindre
 * retouche d'un document produit par un outil externe passe par là.
 *
 * PÉRIMÈTRE, à lire avant de réutiliser ce module. Il est conçu pour les archives PLATES
 * produites par pandoc ou LibreOffice — docx, xlsx, pptx —, celles que nous venons nous-mêmes
 * de faire écrire. Ne conviennent PAS, et sont refusées explicitement plutôt que corrompues
 * en silence :
 *   • ODT et EPUB, dont la spécification impose une entrée `mimetype` en PREMIER et NON
 *     COMPRESSÉE ; `archiver` déflate tout et n'ordonne rien, l'archive rendue ne serait plus
 *     reconnue à sa signature ;
 *   • les archives portant des entrées « répertoire », qu'`archiver` retransformerait en
 *     fichiers vides au nom terminé par une barre oblique ;
 *   • ZIP64, chiffrement, compression autre que « stocké » ou « déflaté ».
 *
 * Ce que la réécriture ne préserve pas, même sur le périmètre soutenu : les horodatages, les
 * attributs externes, le commentaire d'archive.
 */

const SIGNATURE_FIN = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const SIGNATURE_ENTREE = 0x02014b50;
const SIGNATURE_LOCALE = 0x04034b50;

/**
 * Plafond du total décompressé.
 *
 * `inflateRawSync` ne s'arrête pas tout seul, et l'entrée est pilotée par le visiteur : un
 * Markdown portant une grosse image en base64 produit un docx dont le média se retrouve
 * entièrement en mémoire. Une petite machine n'a pas de mémoire en réserve, et cette lecture se fait hors
 * de la file d'attente des travaux lourds. 256 Mo laissent passer tout document réaliste
 * — le téléversement est plafonné à 100 Mo — et arrêtent le reste.
 */
const MAX_DECOMPRESSE = 256 * 1024 * 1024;

export interface EntreeZip {
  nom: string;
  donnees: Buffer;
}

/** Refus typé, pour distinguer « je ne sais pas lire » d'un défaut de programmation. */
export class ZipIllisible extends Error {}

const exiger = (condition: boolean, raison: string): void => {
  if (!condition) throw new ZipIllisible(`archive ZIP illisible : ${raison}`);
};

interface EntreeBrute {
  nom: string;
  /** Description de l'entrée dans l'annuaire : partie fixe de 46 octets, puis le nom. */
  fiche: Buffer;
  methode: number;
  tailleReelle: number;
  brut: Buffer;
}

/**
 * Parcourt les entrées d'une archive, dans l'ordre de son annuaire central, sans les décompresser.
 *
 * Les tailles sont lues dans l'annuaire et non dans les en-têtes locaux : ces derniers
 * peuvent légitimement porter des zéros quand l'archive a été écrite en flux, et seul
 * l'annuaire fait foi. Les LONGUEURS de nom et de champ additionnel, en revanche, sont
 * relues dans l'en-tête local, où elles peuvent différer — c'est la source de décalage
 * numéro un de ce genre de code.
 *
 * En cas de doute, cette fonction LÈVE. Elle ne rend jamais des octets dont elle n'est pas
 * sûre : c'est toute la raison des contrôles ci-dessous.
 */
function* annuaire(archive: Buffer): Generator<EntreeBrute> {
  const finAnnuaire = archive.lastIndexOf(SIGNATURE_FIN);
  exiger(finAnnuaire >= 0 && finAnnuaire + 22 <= archive.length, 'annuaire central introuvable');

  const nombre = archive.readUInt16LE(finAnnuaire + 10);
  let position = archive.readUInt32LE(finAnnuaire + 16);
  // Une seule valeur saturée marque le format ZIP64, dont l'annuaire vit ailleurs. D'autres
  // bibliothèques le liraient, et verraient donc un autre contenu que celui contrôlé ici.
  const zip64 = [4, 6, 8, 10].some((o) => archive.readUInt16LE(finAnnuaire + o) === 0xffff)
    || [12, 16].some((o) => archive.readUInt32LE(finAnnuaire + o) === 0xffffffff);
  exiger(!zip64, 'format ZIP64 non pris en charge');

  for (let i = 0; i < nombre; i += 1) {
    exiger(position + 46 <= archive.length, `entrée ${i} hors du fichier`);
    exiger(archive.readUInt32LE(position) === SIGNATURE_ENTREE, `entrée ${i} malformée`);

    const drapeaux = archive.readUInt16LE(position + 8);
    const methode = archive.readUInt16LE(position + 10);
    const tailleCompressee = archive.readUInt32LE(position + 20);
    const tailleReelle = archive.readUInt32LE(position + 24);
    const longueurNom = archive.readUInt16LE(position + 28);
    const longueurExtra = archive.readUInt16LE(position + 30);
    const longueurCommentaire = archive.readUInt16LE(position + 32);
    const debutLocal = archive.readUInt32LE(position + 42);

    exiger(![tailleCompressee, tailleReelle, debutLocal].includes(0xffffffff), 'format ZIP64 non pris en charge');
    exiger(position + 46 + longueurNom <= archive.length, `nom de l’entrée ${i} tronqué`);
    const nom = archive.toString('utf8', position + 46, position + 46 + longueurNom);

    // Bit 0 du drapeau d'usage général : l'entrée est chiffrée. Une entrée chiffrée mais
    // STOCKÉE se serait recopiée telle quelle, en-tête de chiffrement compris — c'est-à-dire
    // exactement le « rendre des octets faux » que ce module s'interdit.
    exiger((drapeaux & 0x0001) === 0, `« ${nom} » est chiffrée`);
    exiger(methode === 0 || methode === 8, `« ${nom} » utilise la compression ${methode}`);

    exiger(debutLocal + 30 <= archive.length, `en-tête local de « ${nom} » hors du fichier`);
    exiger(archive.readUInt32LE(debutLocal) === SIGNATURE_LOCALE, `en-tête local de « ${nom} » malformé`);
    const debutDonnees = debutLocal + 30
      + archive.readUInt16LE(debutLocal + 26)
      + archive.readUInt16LE(debutLocal + 28);
    exiger(debutDonnees + tailleCompressee <= archive.length, `données de « ${nom} » tronquées`);

    yield { nom, fiche: archive.subarray(position, position + 46 + longueurNom), methode, tailleReelle, brut: archive.subarray(debutDonnees, debutDonnees + tailleCompressee) };

    position += 46 + longueurNom + longueurExtra + longueurCommentaire;
  }

  // L'annuaire doit se terminer exactement là où commence sa fin. Ce contrôle attrape d'un
  // coup les deux cas qui, sinon, TRONQUERAIENT l'archive en silence : plus de 65 535 entrées
  // (le compteur ne tient que sur seize bits), et un commentaire d'archive contenant par
  // hasard la signature de fin, qui détournerait la recherche vers un faux annuaire.
  exiger(position === finAnnuaire, 'l’annuaire central ne se referme pas où il devrait');
}

/** Rend toutes les entrées d'une archive, décompressées. */
export function lireZip(archive: Buffer): EntreeZip[] {
  const entrees: EntreeZip[] = [];
  let total = 0;
  for (const { nom, methode, tailleReelle, brut } of annuaire(archive)) {
    total += methode === 0 ? brut.length : tailleReelle;
    exiger(total <= MAX_DECOMPRESSE, 'contenu décompressé au-delà du plafond');
    const donnees = methode === 0 ? Buffer.from(brut) : inflateRawSync(brut, { maxOutputLength: MAX_DECOMPRESSE });
    entrees.push({ nom, donnees });
  }
  return entrees;
}

/**
 * Décompresse une archive par morceaux, sans rien garder, et passe chaque morceau à `voir`.
 *
 * Les tailles annoncées par l'archive peuvent mentir : seule la décompression dit la vérité.
 * `voir` arrête tout en levant une erreur.
 */
export async function parcourirZip(archive: Buffer, voir: (morceau: Buffer) => void): Promise<void> {
  for (const { methode, brut } of annuaire(archive)) {
    if (methode === 0) {
      voir(brut);
      continue;
    }
    // Pas de `pipeline` : selon la version de Node, il remplace l'erreur levée par `voir` par « AbortError ».
    const flux = createInflateRaw();
    flux.end(brut);
    for await (const m of flux as AsyncIterable<Buffer>) voir(m);
  }
}

/**
 * Refait une archive avec les seules entrées que `annuaire` a vues, sans recompresser.
 *
 * Une archive piégée peut montrer un contenu à ce module et un autre à la bibliothèque qui la
 * lira ensuite. Recomposée, elle n'a plus qu'une seule lecture possible.
 */
export function recomposerZip(archive: Buffer): Buffer {
  const locales: Buffer[] = [];
  const fiches: Buffer[] = [];
  let position = 0;
  for (const { fiche, brut } of annuaire(archive)) {
    const f = Buffer.from(fiche);
    f.writeUInt16LE(f.readUInt16LE(8) & 0x0800, 8); // ne garder que « nom en UTF-8 »
    f.writeUInt16LE(0, 30); // ni champ additionnel
    f.writeUInt16LE(0, 32); // ni commentaire
    f.writeUInt32LE(position, 42);
    const locale = Buffer.alloc(30);
    locale.writeUInt32LE(SIGNATURE_LOCALE, 0);
    f.copy(locale, 4, 6, 30); // de la version aux tailles, puis la longueur du nom : même ordre
    fiches.push(f);
    locales.push(locale, f.subarray(46), brut);
    position += 30 + f.length - 46 + brut.length;
  }
  const annuaireNeuf = Buffer.concat(fiches);
  const fin = Buffer.alloc(22);
  SIGNATURE_FIN.copy(fin);
  fin.writeUInt16LE(fiches.length, 8);
  fin.writeUInt16LE(fiches.length, 10);
  fin.writeUInt32LE(annuaireNeuf.length, 12);
  fin.writeUInt32LE(position, 16);
  return Buffer.concat([...locales, annuaireNeuf, fin]);
}

/** Écrit des entrées dans une archive ZIP, à l'emplacement demandé. */
export async function ecrireZip(entrees: readonly EntreeZip[], destination: string): Promise<void> {
  const archive = archiver('zip', { zlib: { level: 9 } });
  const sortie = createWriteStream(destination);
  const fini = new Promise<void>((resolve, reject) => {
    sortie.on('close', () => resolve());
    sortie.on('error', reject);
    archive.on('error', reject);
  });
  for (const e of entrees) archive.append(e.donnees, { name: e.nom });
  archive.pipe(sortie);
  // `finalize()` et `fini` sont attendus ENSEMBLE : attendre le premier seul laissait son
  // rejet sans destinataire, et l'échec ressortait en « unhandledRejection » sans rapport
  // avec sa cause.
  await Promise.all([archive.finalize(), fini]);
}

/**
 * Applique `transformation` à une entrée d'une archive, sur place.
 *
 * Rend `true` si le fichier a été réécrit. Sur toute anomalie — archive illisible, hors
 * périmètre, entrée absente, texte inchangé, échec d'écriture — l'archive d'ORIGINE est
 * laissée intacte et la fonction rend `false`. C'est garanti par une écriture dans un
 * fichier VOISIN suivie d'un renommage : écrire directement sur le chemin lu le tronquait
 * dès l'ouverture, et la moindre erreur en cours d'écriture détruisait alors le document
 * que la retouche prétendait améliorer.
 */
export async function retoucherEntreeZip(
  chemin: string,
  nomEntree: string,
  transformation: (texte: string) => string,
): Promise<boolean> {
  let entrees: EntreeZip[];
  try {
    entrees = lireZip(await readFile(chemin));
  } catch {
    return false;
  }
  // Hors périmètre : voir l'en-tête du module. Mieux vaut ne rien faire que rendre une
  // archive qu'un lecteur refusera.
  if (entrees.some((e) => e.nom.endsWith('/')) || entrees[0]?.nom === 'mimetype') return false;

  const cible = entrees.find((e) => e.nom === nomEntree);
  if (!cible) return false;

  const voisin = `${chemin}.retouche`;
  try {
    const avant = cible.donnees.toString('utf8');
    const apres = transformation(avant);
    if (apres === avant) return false;
    cible.donnees = Buffer.from(apres, 'utf8');

    await ecrireZip(entrees, voisin);
    await rename(voisin, chemin);
    return true;
  } catch {
    await unlink(voisin).catch(() => {});
    return false;
  }
}
