import { writeFile } from 'node:fs/promises';
import { PDFDict, PDFName, PDFRef } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { loadPdf } from './load.js';
import { runHeavy } from '../../utils/concurrency.js';

/**
 * Supprime les métadonnées identifiantes d'un PDF.
 *
 * Quatre fuites subsistaient, sur un outil dont c'est justement la raison d'être.
 *
 * 1. LA DATE DE CRÉATION. Les six champs texte étaient bien vidés, mais `/CreationDate`
 *    n'était pas touché. Mesuré : un document daté du 14 mars 2019
 *    ressortait daté du 14 mars 2019. Or c'est une donnée personnelle à part entière —
 *    elle dit quand vous avez rédigé, et à quelle heure.
 *
 * 2. LES MÉTADONNÉES XMP. Acrobat, InDesign et Word écrivent EN PLUS un flux XML dans
 *    `/Metadata`, qui redouble le titre et l'auteur et ajoute l'outil d'origine. Vider le
 *    dictionnaire d'information laissait tout cela intact : le nom de l'auteur restait
 *    lisible dans le fichier, en clair.
 *
 * 3. LA LISTE BLANCHE. On effaçait neuf clés connues. Word écrit aussi `/Company`,
 *    `/SourceModified`, `/AAPL:Keywords` ; les logiciels métier écrivent ce qu'ils veulent.
 *    Une liste blanche ne peut pas suivre. On vide donc le dictionnaire ENTIER : il n'existe
 *    aucune clé d'information dont la disparition gêne un lecteur.
 *
 * 4. L'IDENTIFIANT DE DOCUMENT `/ID`. Deux chaînes que tout enregistrement conserve, et qui
 *    relient donc entre elles toutes les versions d'un même fichier — exactement le reproche
 *    fait au `xmpMM:DocumentID` du bloc XMP. Il est facultatif hors chiffrement.
 *
 * Deux enseignements au passage. Écrire une chaîne vide ne suffit pas : « /Author () » dit
 * encore qu'il y avait un auteur, il faut effacer la clé. Et supprimer la RÉFÉRENCE à un
 * objet ne suffit pas non plus — pdf-lib réécrit tout ce qui est enregistré, orphelin ou
 * non ; vérifié sur pièces, « Camille Exemple » se lisait encore dans les octets après
 * suppression de la seule clé.
 *
 * Le contenu des pages, lui, n'est pas touché.
 */
export function stripPdfMetadata(inputPath: string): Promise<string> {
  // Sous la file lourde, comme tous les traitements pdf-lib : chargement et sauvegarde
  // matérialisent le document entier, et ce service était l'un des six derniers à le faire
  // sans aucune limite de concurrence.
  return runHeavy(() => retirerMetadonnees(inputPath));
}

async function retirerMetadonnees(inputPath: string): Promise<string> {
  const doc = await loadPdf(inputPath);

  // `keys()` rend une copie du tableau : on peut effacer en le parcourant.
  const info = doc.context.lookupMaybe(doc.context.trailerInfo.Info, PDFDict);
  if (info) for (const cle of info.keys()) info.delete(cle);
  const refInfo = doc.context.trailerInfo.Info;
  if (refInfo instanceof PDFRef) doc.context.delete(refInfo);
  doc.context.trailerInfo.Info = undefined;
  doc.context.trailerInfo.ID = undefined;

  // XMP au niveau du document et des pages, et `/PieceInfo` — les données privées que les
  // logiciels d'édition laissent derrière eux pour se retrouver d'une session à l'autre.
  //
  // Limite connue et assumée : on retire l'objet de PREMIER niveau. Si un `/PieceInfo`
  // d'Illustrator porte à son tour un flux privé indirect, ce flux reste enregistré. Le
  // couvrir demanderait un ramasse-miettes complet du document, dont le risque — supprimer
  // par erreur un objet réellement partagé — dépasse le gain sur ce cas de figure.
  for (const noeud of [doc.catalog, ...doc.getPages().map((p) => p.node)]) {
    for (const nom of ['Metadata', 'PieceInfo']) {
      const cle = PDFName.of(nom);
      const valeur = noeud.get(cle);
      noeud.delete(cle);
      if (valeur instanceof PDFRef) doc.context.delete(valeur);
    }
  }

  const dest = outputPath('sans-metadonnees.pdf');
  await writeFile(dest, await doc.save());
  return dest;
}
