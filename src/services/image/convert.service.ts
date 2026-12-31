import sharp, { type Sharp } from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from './process.js';
import type { ImageResult } from './compress.service.js';

type Target = { ext: string; apply: (p: Sharp, q: number) => Sharp };

const TARGETS: Record<string, Target> = {
  jpg: { ext: 'jpg', apply: (p, q) => p.flatten({ background: '#ffffff' }).jpeg({ quality: q, mozjpeg: true }) },
  jpeg: { ext: 'jpg', apply: (p, q) => p.flatten({ background: '#ffffff' }).jpeg({ quality: q, mozjpeg: true }) },
  png: { ext: 'png', apply: (p) => p.png({ compressionLevel: 9 }) },
  webp: { ext: 'webp', apply: (p, q) => p.webp({ quality: q }) },
};

/** Convertit une image vers `target` (jpg|png|webp). Renvoie le chemin de sortie. */
export async function convertImage(
  inputPath: string,
  target = 'jpg',
  quality = 90,
): Promise<ImageResult> {
  const t = TARGETS[target.toLowerCase()];
  if (!t) {
    throw new AppError(`Format cible non pris en charge : "${target}" (jpg|png|webp).`, 400);
  }

  const out = outputPath(`converti.${t.ext}`);
  await runHeavy(() => t.apply(sharp(inputPath, SHARP_INPUT).rotate(), quality).toFile(out));
  return { path: out, ext: t.ext };
}
