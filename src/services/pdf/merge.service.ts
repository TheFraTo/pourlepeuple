import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { loadPdf } from './load.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';

/** Plafond cumulé de pages pour la fusion (jusqu'à 20 fichiers). */
const MERGE_MAX_PAGES = 1000;

/** Fusionne plusieurs PDF (dans l'ordre fourni) en un seul. Renvoie le chemin de sortie. */
export async function mergePdfs(inputPaths: string[]): Promise<string> {
  if (inputPaths.length < 2) {
    throw new AppError('La fusion nécessite au moins 2 fichiers PDF.', 400);
  }

  return runHeavy(async () => {
    const merged = await PDFDocument.create();
    let totalPages = 0;

    for (const input of inputPaths) {
      const doc = await loadPdf(input);
      totalPages += doc.getPageCount();
      if (totalPages > MERGE_MAX_PAGES) throw new AppError(`Fusion trop volumineuse : plus de ${MERGE_MAX_PAGES} pages au total.`, 413);
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }

    const out = outputPath('fusion.pdf');
    await writeFile(out, await merged.save());
    return out;
  });
}
