import { readFile, writeFile } from 'node:fs/promises';
import { StandardFonts, rgb } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { loadPdf } from './load.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { dessinerImage, incorporerPng, pixelsPng } from './incorporer-png.js';

export interface SignOptions {
  page?: number; // 1-based ; défaut = dernière page
  position?: string; // bottom-right (défaut), bottom-left, top-right, top-left, center
  width?: number; // largeur de la signature en points (défaut 150)
  date?: boolean; // ajoute la date sous la signature
}

const POSITIONS = new Set(['bottom-right', 'bottom-left', 'top-right', 'top-left', 'center']);

/** Appose une image de signature (+ date optionnelle) sur un PDF. Signature visuelle (non cryptographique). */
export async function signPdfVisual(
  pdfPath: string,
  imagePath: string,
  opts: SignOptions,
): Promise<string> {
  // Les refus bon marché passent AVANT la file : une position inconnue, une signature qui
  // n'est ni PNG ni JPG ou un PNG géant (en-tête seul) se voient sans toucher au PDF, et ne
  // doivent donc pas consommer une place. Seuls le chargement du document, l'incorporation de l'image et la sauvegarde
  // — le vrai coût — prennent un créneau.
  const position = opts.position ?? 'bottom-right';
  if (!POSITIONS.has(position)) throw new AppError(`Position invalide : "${position}".`, 400);

  const imgBytes = await readFile(imagePath);
  const isPng = imgBytes[0] === 0x89 && imgBytes[1] === 0x50;
  const isJpg = imgBytes[0] === 0xff && imgBytes[1] === 0xd8;
  if (!isPng && !isJpg) throw new AppError('La signature doit être une image PNG ou JPG.', 415);
  if (isPng) await pixelsPng(imagePath);

  return runHeavy(() => apposerSignature(pdfPath, imagePath, isPng ? null : imgBytes, position, opts));
}

async function apposerSignature(
  pdfPath: string,
  imagePath: string,
  jpg: Buffer | null,
  position: string,
  opts: SignOptions,
): Promise<string> {
  const doc = await loadPdf(pdfPath);

  const img = jpg ? await doc.embedJpg(jpg) : await incorporerPng(doc, imagePath);

  const pages = doc.getPages();
  const idx = opts.page && opts.page >= 1 && opts.page <= pages.length ? opts.page - 1 : pages.length - 1;
  const page = pages[idx]!;
  const { width: pw, height: ph } = page.getSize();

  const sigW = Math.min(opts.width && opts.width > 0 ? opts.width : 150, pw * 0.6);
  const sigH = (img.height / img.width) * sigW;
  const margin = 36;

  let x = pw - sigW - margin;
  let y = margin;
  if (position.includes('left')) x = margin;
  if (position.startsWith('top')) y = ph - sigH - margin;
  if (position === 'center') {
    x = (pw - sigW) / 2;
    y = (ph - sigH) / 2;
  }

  dessinerImage(page, img, { x, y, width: sigW, height: sigH });

  if (opts.date) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText(`Signé le ${new Date().toLocaleDateString('fr-FR')}`, {
      x,
      y: Math.max(4, y - 14),
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3),
    });
  }

  const out = outputPath('signe.pdf');
  await writeFile(out, await doc.save());
  return out;
}
