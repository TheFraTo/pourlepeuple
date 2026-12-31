import { writeFile } from 'node:fs/promises';
import { StandardFonts, rgb, degrees } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { NON_LATIN_MESSAGE } from './text-encoding.js';
import { loadPdf } from './load.js';

export interface PdfWatermarkOptions {
  text: string;
  opacity?: number;
  size?: number;
}

/** Plafond de pages : protège le serveur (pdf-lib charge tout en mémoire). Cohérent split-all/merge. */
const MAX_PAGES = 1000;

/** Superpose un filigrane texte en diagonale sur chaque page. */
export async function watermarkPdf(inputPath: string, opts: PdfWatermarkOptions): Promise<string> {
  const text = (opts.text ?? '').trim();
  if (!text) throw new AppError('Texte du filigrane requis.', 400);
  const opacity = Math.min(1, Math.max(0.05, opts.opacity ?? 0.3));

  const src = await loadPdf(inputPath);
  const count = src.getPageCount();
  if (count > MAX_PAGES) throw new AppError(`Document trop volumineux : ${count} pages (maximum ${MAX_PAGES}).`, 413);

  return runHeavy(async () => {
    const font = await src.embedFont(StandardFonts.HelveticaBold);

    for (const page of src.getPages()) {
      const { width, height } = page.getSize();
      const size = opts.size && opts.size > 0 ? opts.size : Math.round(Math.min(width, height) / 10);
      // StandardFonts (WinAnsi) ne supporte pas l'arabe/CJK/cyrillique/turc İ : on échoue
      // proprement en 422 plutôt qu'un 500 brut, en orientant vers l'éditeur visuel.
      let textW: number;
      try {
        textW = font.widthOfTextAtSize(text, size);
      } catch {
        throw new AppError(NON_LATIN_MESSAGE, 422);
      }
      // Point de départ décalé pour centrer le texte en diagonale (45°).
      const dx = (textW / 2) * Math.cos(Math.PI / 4);
      const dy = (textW / 2) * Math.sin(Math.PI / 4);
      try {
        page.drawText(text, {
          x: width / 2 - dx,
          y: height / 2 - dy,
          size,
          font,
          color: rgb(0.5, 0.5, 0.5),
          opacity,
          rotate: degrees(45),
        });
      } catch {
        throw new AppError(NON_LATIN_MESSAGE, 422);
      }
    }

    const out = outputPath('filigrane.pdf');
    await writeFile(out, await src.save());
    return out;
  });
}
