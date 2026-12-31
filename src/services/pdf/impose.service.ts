import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';

const A4 = { w: 595.28, h: 841.89 };
const GRIDS: Record<number, [number, number]> = { 2: [2, 1], 4: [2, 2], 6: [2, 3], 9: [3, 3] };
/** Plafond de pages pour protéger le serveur (pdf-lib charge tout en mémoire). */
const MAX_PAGES = 500;

/** Place plusieurs pages source par feuille (2, 4, 6 ou 9). */
export async function nUpPdf(inputPath: string, n: number): Promise<string> {
  const per = GRIDS[n] ? n : 2;
  const [cols, rows] = GRIDS[per];
  const landscape = cols > rows;
  const sheetW = landscape ? A4.h : A4.w;
  const sheetH = landscape ? A4.w : A4.h;
  const margin = 14;
  const gap = 8;
  const cellW = (sheetW - 2 * margin - (cols - 1) * gap) / cols;
  const cellH = (sheetH - 2 * margin - (rows - 1) * gap) / rows;

  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  if (total > MAX_PAGES) throw new AppError(`Document trop volumineux : ${total} pages (maximum ${MAX_PAGES}).`, 413);

  return runHeavy(async () => {
    const out = await PDFDocument.create();
    const embedded = await out.embedPdf(src, src.getPageIndices());

    for (let i = 0; i < embedded.length; i += per) {
      const page = out.addPage([sheetW, sheetH]);
      for (let k = 0; k < per && i + k < embedded.length; k += 1) {
        const ep = embedded[i + k]!;
        const col = k % cols;
        const row = Math.floor(k / cols);
        const scale = Math.min(cellW / ep.width, cellH / ep.height);
        const w = ep.width * scale;
        const h = ep.height * scale;
        const x = margin + col * (cellW + gap) + (cellW - w) / 2;
        const yTop = margin + row * (cellH + gap);
        const y = sheetH - yTop - cellH + (cellH - h) / 2;
        page.drawPage(ep, { x, y, width: w, height: h });
      }
    }

    const dest = outputPath(`${per}-pages-par-feuille.pdf`);
    await writeFile(dest, await out.save());
    return dest;
  });
}

/** Imposition livret (saddle-stitch) : 2 pages/face, ordre de pliage, complété à un multiple de 4. */
export async function bookletPdf(inputPath: string): Promise<string> {
  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  if (total > MAX_PAGES) throw new AppError(`Document trop volumineux : ${total} pages (maximum ${MAX_PAGES}).`, 413);
  const padded = Math.ceil(total / 4) * 4;

  const order: number[] = [];
  let left = 0;
  let right = padded - 1;
  while (left < right) {
    order.push(right, left, left + 1, right - 1);
    left += 2;
    right -= 2;
  }

  return runHeavy(async () => {
    const out = await PDFDocument.create();
    const embedded = await out.embedPdf(src, src.getPageIndices());

    const sheetW = A4.h; // paysage
    const sheetH = A4.w;
    const cols = 2;
    const margin = 14;
    const gap = 8;
    const cellW = (sheetW - 2 * margin - gap) / cols;
    const cellH = sheetH - 2 * margin;

    for (let i = 0; i < order.length; i += 2) {
      const page = out.addPage([sheetW, sheetH]);
      for (let k = 0; k < 2; k += 1) {
        const pi = order[i + k]!;
        if (pi >= total) continue; // page de complément vierge
        const ep = embedded[pi]!;
        const scale = Math.min(cellW / ep.width, cellH / ep.height);
        const w = ep.width * scale;
        const h = ep.height * scale;
        const x = margin + k * (cellW + gap) + (cellW - w) / 2;
        const y = margin + (cellH - h) / 2;
        page.drawPage(ep, { x, y, width: w, height: h });
      }
    }

    const dest = outputPath('livret.pdf');
    await writeFile(dest, await out.save());
    return dest;
  });
}
