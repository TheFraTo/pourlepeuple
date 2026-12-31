import { mkdtemp, readdir, rm, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/env.js';
import { run } from '../../utils/exec.js';
import { argumentProfil } from './libreoffice-profil.js';
import { isolerBureautique } from '../../utils/isolation.js';
import { extractPdfText } from './text.service.js';
import { estPdfChiffre } from './apart.js';
import { verifierEnTetePdf, PDF_PROTEGE } from './load.js';
import { outputPath } from '../../utils/tmp.js';
import { AppError, MESSAGE_LIBREOFFICE_DELAI, estDelaiDepasse } from '../../utils/errors.js';

// PDF -> bureautique : seules les cibles « texte » sont pertinentes (import PDF -> Writer).
// xlsx/pptx depuis un PDF n'ont pas de sens (le PDF n'a pas la structure correspondante).
const TARGETS: Record<string, { ext: string; mime: string }> = {
  docx: { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  odt: { ext: 'odt', mime: 'application/vnd.oasis.opendocument.text' },
  rtf: { ext: 'rtf', mime: 'application/rtf' },
  // L'encodage est annoncé : Ghostscript rend de l'UTF-8, et sans cette précision un
  // navigateur retombe sur son encodage par défaut et abîme tous les accents.
  txt: { ext: 'txt', mime: 'text/plain; charset=utf-8' },
};

export interface OfficeResult {
  path: string;
  mime: string;
  ext: string;
}

/** Convertit un PDF en document éditable (Word/ODT/RTF/TXT) via LibreOffice. Qualité variable. */
export async function pdfToOffice(inputPath: string, target = 'docx'): Promise<OfficeResult> {
  const t = TARGETS[target.toLowerCase()];
  if (!t) throw new AppError(`Format cible non supporté : "${target}" (docx|odt|rtf|txt).`, 400);

  // La cible « texte brut » ne passe PAS par LibreOffice, qui la rate systématiquement :
  // l'import PDF dépose le texte dans des cadres de dessin, et l'export texte n'écrit jamais
  // leur contenu. Mesuré sur un PDF de trois pages : LibreOffice rend 3 octets en 8,4 s,
  // Ghostscript 249 octets de vrai texte en 0,22 s. Ce n'est pas une affaire d'encodage —
  // le filtre « Text (encoded):UTF8 » rend le même fichier vide.
  //
  // On délègue donc à l'extracteur de texte, qui refuse aussi proprement un PDF scanné au
  // lieu de livrer un fichier vide en code 200.
  if (t.ext === 'txt') {
    return { path: await extractPdfText(inputPath), mime: t.mime, ext: t.ext };
  }

  // Contrôler l'entrée AVANT de démarrer LibreOffice. Sans ce contrôle, un fichier vide ou
  // qui n'est pas un PDF coûtait 2 à 3 s de démarrage pour un « La conversion a échoué » qui
  // ne disait rien. Contrôle d'en-tête seulement, et non
  // `verifierPdfExploitable` : voir `verifierEnTetePdf` pour les PDF protégés contre la
  // seule modification, que LibreOffice convertit très bien.
  await verifierEnTetePdf(inputPath);

  const bin = config.libreoffice.bin;
  const dir = await mkdtemp(path.join(config.dirs.output, 'pdf2o-'));
  try {
    const src = path.join(dir, 'in.pdf');
    await copyFile(inputPath, src);
    const profil = await argumentProfil(dir);

    // Même isolation que dans le sens inverse (officeToPdf) : LibreOffice suit les
    // références externes des documents qu'on lui confie, et le PDF vient d'un visiteur.
    // Appliqué ici par cohérence et non parce qu'un exploit a été démontré sur l'import PDF :
    // laisser un seul des deux sens ouvert reviendrait à ne fermer qu'une porte sur deux.
    const cmd = await isolerBureautique({
      bin,
      args: [
        '--headless', '--norestore',
        profil,
        '--infilter=writer_pdf_import',
        '--convert-to', t.ext, '--outdir', dir, src,
      ],
    }, dir);

    try {
      await run(cmd.bin, cmd.args, { timeoutMs: 180_000 });
    } catch (err) {
      // Enveloppé, un binaire absent remonte en code 127 émis par l'enveloppe et non plus
      // en ENOENT : sans ce second test, une installation manquante passerait pour un
      // document illisible.
      const e = err as { code?: string | number };
      if (e.code === 'ENOENT' || e.code === 127) {
        throw new AppError(
          `LibreOffice introuvable ("${bin}"). Installez-le (apt install libreoffice) ou ajustez LIBREOFFICE_BIN.`,
          503,
        );
      }
      if (estDelaiDepasse(err)) throw new AppError(MESSAGE_LIBREOFFICE_DELAI, 422);
      // L'échec est acquis : on peut maintenant regarder pourquoi. Un PDF qui demande un mot
      // de passe à l'ouverture a sa solution sur le site, autant la nommer.
      if (await estPdfChiffre(inputPath)) throw new AppError(PDF_PROTEGE, 422);
      throw new AppError('La conversion a échoué.', 422);
    }

    const file = (await readdir(dir)).find((f) => f.toLowerCase().endsWith(`.${t.ext}`));
    if (!file) {
      // LibreOffice ne plante pas sur un PDF qui exige un mot de passe à l'ouverture : il
      // sort en code 0 sans rien écrire (mesuré). C'est donc ICI que ce cas se reconnaît.
      if (await estPdfChiffre(inputPath)) throw new AppError(PDF_PROTEGE, 422);
      throw new AppError('La conversion n’a produit aucun fichier.', 422);
    }

    const out = outputPath(`converti.${t.ext}`);
    await copyFile(path.join(dir, file), out);
    return { path: out, mime: t.mime, ext: t.ext };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
