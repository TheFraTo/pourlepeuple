import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';

/** Plafond de pages pour protéger le serveur (pdf-lib charge tout en mémoire). */
const MAX_PAGES = 500;
/** Plafond de pages EN SORTIE : `order` peut répéter des pages (ex. "1,1,1,…") → PDF illimité. */
const MAX_OUTPUT_PAGES = 1000;

/**
 * Réorganise un PDF selon un ordre de pages (ex. "3,1,2").
 * Les pages omises sont supprimées ; une page peut être répétée.
 */
export async function organizePdf(inputPath: string, order: string): Promise<string> {
  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  if (total > MAX_PAGES) throw new AppError(`Document trop volumineux : ${total} pages (maximum ${MAX_PAGES}).`, 413);

  const clean = order.replace(/\s+/g, '');
  if (!clean) throw new AppError('Ordre des pages requis (ex. "3,1,2").', 400);

  const indices = clean.split(',').map((tok) => {
    const n = Number.parseInt(tok, 10);
    if (!Number.isInteger(n) || String(n) !== tok || n < 1 || n > total) {
      throw new AppError(`Page invalide : "${tok}" (attendu 1 à ${total}).`, 400);
    }
    return n - 1;
  });

  // `order` peut répéter des pages : on borne aussi la SORTIE, pas seulement l'entrée.
  if (indices.length > MAX_OUTPUT_PAGES) {
    throw new AppError(`Trop de pages en sortie : ${indices.length} (maximum ${MAX_OUTPUT_PAGES}).`, 413);
  }

  return runHeavy(async () => {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));

    const dest = outputPath('organise.pdf');
    await writeFile(dest, await out.save());
    return dest;
  });
}
