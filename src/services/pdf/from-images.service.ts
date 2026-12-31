import { open, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { dessinerImage, incorporerPng, pixelsPng } from './incorporer-png.js';

/** Plafond d'images : leurs octets compressés sont tous en mémoire à la sauvegarde. */
const MAX_IMAGES = 100;

/**
 * Plafond du TOTAL de pixels PNG d'un envoi, en plus de la limite commune par image.
 *
 * La mémoire n'en dépend presque plus (voir incorporer-png.ts), mais le temps, si : une image
 * transparente de 99 Mpx occupe un créneau de la file 1,7 s sur un PC, davantage sur le
 * serveur, et l'envoi peut en compter vingt. 300 Mpx laissent passer vingt photos de 12 Mpx.
 *
 * Les JPEG n'y comptent pas : pdf-lib les recopie tels quels, sans les décoder.
 */
const MAX_PIXELS_PNG = 300_000_000;

type Format = 'png' | 'jpg';

async function formatImage(chemin: string): Promise<Format> {
  const fichier = await open(chemin, 'r');
  try {
    const { buffer: o } = await fichier.read(Buffer.alloc(2), 0, 2, 0);
    if (o[0] === 0x89 && o[1] === 0x50) return 'png';
    if (o[0] === 0xff && o[1] === 0xd8) return 'jpg';
  } finally {
    await fichier.close();
  }
  throw new AppError('Seules les images JPG et PNG sont prises en charge.', 415);
}

/** Assemble des images (JPG/PNG) en un PDF, une image par page. */
export async function imagesToPdf(inputPaths: string[]): Promise<string> {
  if (inputPaths.length < 1) throw new AppError('Au moins une image requise.', 400);
  if (inputPaths.length > MAX_IMAGES) {
    throw new AppError(`Trop d'images : ${inputPaths.length} (maximum ${MAX_IMAGES}).`, 413);
  }

  // Refus bon marché AVANT la file : seuls les en-têtes sont lus.
  const formats: Format[] = [];
  let pixels = 0;
  for (const p of inputPaths) {
    const format = await formatImage(p);
    formats.push(format);
    if (format === 'png') pixels += await pixelsPng(p);
  }
  if (pixels > MAX_PIXELS_PNG) {
    throw new AppError(
      `Ces images PNG font ${Math.ceil(pixels / 1_000_000)} mégapixels au total `
      + `(maximum ${MAX_PIXELS_PNG / 1_000_000}). Envoyez-en moins à la fois, ou convertissez-les en JPG.`,
      413,
    );
  }

  return runHeavy(async () => {
    const doc = await PDFDocument.create();

    for (const [i, p] of inputPaths.entries()) {
      const img = formats[i] === 'png' ? await incorporerPng(doc, p) : await doc.embedJpg(await readFile(p));
      const page = doc.addPage([img.width, img.height]);
      dessinerImage(page, img, { x: 0, y: 0, width: img.width, height: img.height });
    }

    const out = outputPath('images.pdf');
    await writeFile(out, await doc.save());
    return out;
  });
}
