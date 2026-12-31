import { writeFile } from 'node:fs/promises';
import { StandardFonts, rgb } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { NON_LATIN_MESSAGE } from './text-encoding.js';
import { loadPdf } from './load.js';

/** Plafond de pages : protège le serveur (pdf-lib charge tout en mémoire). Cohérent split-all/merge. */
const MAX_PAGES = 1000;

export interface PageNumberOptions {
  position?: string;
  startFrom?: number;
  size?: number;
  format?: string; // ex. "{n}" ou "{n}/{total}"
}

const POSITIONS = new Set([
  'bottom-center', 'bottom-right', 'bottom-left',
  'top-center', 'top-right', 'top-left',
]);

/** Insère des numéros de page. */
export async function addPageNumbers(inputPath: string, opts: PageNumberOptions): Promise<string> {
  const position = opts.position ?? 'bottom-center';
  if (!POSITIONS.has(position)) {
    throw new AppError(`Position invalide : "${position}".`, 400);
  }
  const size = opts.size && opts.size > 0 ? opts.size : 12;
  const startFrom = Number.isFinite(opts.startFrom) ? (opts.startFrom as number) : 1;
  const format = opts.format && opts.format.includes('{n}') ? opts.format : '{n}';
  const margin = 24;

  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  if (total > MAX_PAGES) throw new AppError(`Document trop volumineux : ${total} pages (maximum ${MAX_PAGES}).`, 413);

  return runHeavy(async () => {
    const font = await src.embedFont(StandardFonts.Helvetica);
    const pages = src.getPages();

    pages.forEach((page, i) => {
      const label = format.replace('{n}', String(startFrom + i)).replace('{total}', String(total));
      const { width, height } = page.getSize();
      // StandardFonts (WinAnsi) ne supporte pas l'arabe/CJK/cyrillique/turc İ : 422 explicite
      // (le format peut contenir des caractères non latins) plutôt qu'un 500 brut.
      let textW: number;
      try {
        textW = font.widthOfTextAtSize(label, size);
      } catch {
        throw new AppError(NON_LATIN_MESSAGE, 422);
      }

      let x = (width - textW) / 2;
      if (position.endsWith('right')) x = width - textW - margin;
      else if (position.endsWith('left')) x = margin;

      const y = position.startsWith('top') ? height - margin - size : margin;

      try {
        page.drawText(label, { x, y, size, font, color: rgb(0.2, 0.2, 0.2) });
      } catch {
        throw new AppError(NON_LATIN_MESSAGE, 422);
      }
    });

    const out = outputPath('numerote.pdf');
    await writeFile(out, await src.save());
    return out;
  });
}
