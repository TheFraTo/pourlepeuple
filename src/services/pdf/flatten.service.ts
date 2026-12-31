import { writeFile } from 'node:fs/promises';
import { PDFArray, PDFName, PDFRef, type PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { loadPdf } from './load.js';
import { runHeavy } from '../../utils/concurrency.js';

/**
 * Retire des tableaux `/Annots` les entrées qui ne pointent plus sur rien.
 *
 * `flatten()` fige les champs dans le contenu de la page puis SUPPRIME les objets
 * d'annotation correspondants — mais laisse la page continuer de les référencer. Mesuré
 *, avec un formulaire de trois champs : les trois entrées de `/Annots`
 * survivaient, toutes les trois pointant dans le vide. Le document est alors mal formé au
 * sens de la spécification. Les lecteurs courants n'y voient rien, mais un validateur, un
 * outil d'archivage ou une signature électronique peuvent le rejeter — et c'est
 * précisément ce genre de chaîne qui reçoit un PDF aplati.
 *
 * Les annotations VIVANTES sont conservées : liens hypertextes, notes, tampons. Vérifié sur
 * la production, un PDF sans formulaire portant deux liens ressort avec ses deux liens et
 * leurs URL intactes.
 */
function elaguerAnnotations(doc: PDFDocument): void {
  for (const page of doc.getPages()) {
    // `page.node.Annots()` passe par `lookupMaybe`, qui LÈVE quand la clé existe mais n'est
    // pas un tableau — le cas des PDF produits par des générateurs approximatifs. Avant cet
    // élagage, un tel fichier sans formulaire ressortait en 200 sans qu'on regarde jamais
    // `/Annots` ; le laisser lever ici rouvrirait une 500 opaque sur un document qui marchait.
    const brut = page.node.get(PDFName.of('Annots'));
    const annots = doc.context.lookup(brut);
    if (!(annots instanceof PDFArray)) continue;

    const vivantes: Array<ReturnType<PDFArray['get']>> = [];
    for (let i = 0; i < annots.size(); i += 1) {
      const entree = annots.get(i);
      // Une annotation peut être écrite en ligne (dictionnaire) plutôt que référencée :
      // seules les RÉFÉRENCES peuvent devenir orphelines.
      if (entree instanceof PDFRef && doc.context.lookup(entree) === undefined) continue;
      vivantes.push(entree);
    }
    if (vivantes.length === annots.size()) continue;

    if (vivantes.length === 0) {
      page.node.delete(PDFName.of('Annots'));
    } else {
      const tableau = PDFArray.withContext(doc.context);
      for (const v of vivantes) tableau.push(v);
      page.node.set(PDFName.of('Annots'), tableau);
    }
  }
}

/**
 * Aplatit les champs de formulaire (AcroForm) : les valeurs sont figées dans le contenu
 * de la page et ne sont plus modifiables.
 *
 * Un PDF SANS formulaire ressort ré-enregistré par pdf-lib, mais inchangé quant à son
 * contenu. On ne lui invente pas de formulaire au passage : `getForm()` appelle
 * `getOrCreateAcroForm()`, qui CRÉE et enregistre un `/AcroForm` vide quand il n'y en a pas.
 * Le document rendu portait donc une structure de formulaire qu'il n'avait jamais eue.
 */
export function flattenPdf(inputPath: string): Promise<string> {
  // Sous la file lourde : chargement, aplatissement et sauvegarde tiennent dans le MÊME
  // créneau. Les séparer laisserait dehors le chargement, qui matérialise tout le document.
  return runHeavy(async () => {
    const doc = await loadPdf(inputPath);
    if (doc.catalog.get(PDFName.of('AcroForm')) !== undefined) {
      try {
        doc.getForm().flatten();
      } catch {
        /* formulaire illisible ou déjà aplati → on garde le document tel quel */
      }
    }
    elaguerAnnotations(doc);
    const dest = outputPath('aplati.pdf');
    await writeFile(dest, await doc.save());
    return dest;
  });
}
