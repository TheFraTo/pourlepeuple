import { writeFile } from 'node:fs/promises';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';

/** Plafond de pages : protège le serveur (pdf-lib charge tout en mémoire). Cohérent split-all/merge. */
const MAX_PAGES = 1000;

export interface PdfMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Rogne toutes les pages en réduisant la cropBox selon des marges (en points). */
export async function cropPdf(inputPath: string, m: PdfMargins): Promise<string> {
  const { top, right, bottom, left } = m;
  if ([top, right, bottom, left].some((n) => !Number.isFinite(n) || n < 0)) {
    throw new AppError('Marges invalides (valeurs ≥ 0 en points).', 400);
  }

  const src = await loadPdf(inputPath);
  const count = src.getPageCount();
  if (count > MAX_PAGES) throw new AppError(`Document trop volumineux : ${count} pages (maximum ${MAX_PAGES}).`, 413);

  return runHeavy(async () => {
    for (const page of src.getPages()) {
      const { width, height } = page.getSize();
      const newW = width - left - right;
      const newH = height - top - bottom;
      if (newW <= 0 || newH <= 0) {
        throw new AppError('Marges trop grandes : la zone restante est nulle.', 400);
      }
      // CropBox = fenêtre d'affichage, MediaBox = taille physique : beaucoup de pilotes
      // d'impression n'honorent que la MediaBox — on règle les deux au même rectangle,
      // sinon l'impression sort la page entière avec le contenu rogné minuscule au milieu.
      page.setCropBox(left, bottom, newW, newH);
      page.setMediaBox(left, bottom, newW, newH);
    }

    const out = outputPath('rogne.pdf');
    await writeFile(out, await src.save());
    return out;
  });
}
