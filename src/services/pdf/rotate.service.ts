import { writeFile } from 'node:fs/promises';
import { degrees } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';
import { parseRanges } from './split.service.js';

/** Plafond de pages pour protéger le serveur (pdf-lib charge tout en mémoire). */
const MAX_PAGES = 500;

/** Fait pivoter tout ou partie des pages d'un PDF (angle multiple de 90). */
export async function rotatePdf(inputPath: string, angle: number, ranges?: string): Promise<string> {
  if (!Number.isFinite(angle) || angle % 90 !== 0) {
    throw new AppError('Angle multiple de 90 requis (90, 180, 270).', 400);
  }

  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  if (total > MAX_PAGES) throw new AppError(`Document trop volumineux : ${total} pages (maximum ${MAX_PAGES}).`, 413);
  const targets = ranges ? parseRanges(ranges, total) : src.getPageIndices();

  return runHeavy(async () => {
    for (const i of targets) {
      const page = src.getPage(i);
      const next = (((page.getRotation().angle + angle) % 360) + 360) % 360;
      page.setRotation(degrees(next));
    }

    const out = outputPath('pivote.pdf');
    await writeFile(out, await src.save());
    return out;
  });
}
