import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from './process.js';
import type { ImageResult } from './compress.service.js';

export interface CropBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Rogne une image selon un rectangle (px). Renvoie le chemin de sortie. */
export async function cropImage(inputPath: string, box: CropBox): Promise<ImageResult> {
  const { left, top, width, height } = box;
  if ([left, top, width, height].some((n) => !Number.isFinite(n)) || width <= 0 || height <= 0 || left < 0 || top < 0) {
    throw new AppError('Zone de recadrage invalide (left, top ≥ 0 ; width, height > 0).', 400);
  }

  const img = sharp(inputPath, SHARP_INPUT);
  const meta = await img.metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  if (left + width > W || top + height > H) {
    throw new AppError(`Zone hors de l'image (${W}×${H}).`, 400);
  }

  const ext = meta.format === 'jpeg' ? 'jpg' : meta.format ?? 'png';
  const out = outputPath(`recadre.${ext}`);
  await runHeavy(() => img.extract({ left, top, width, height }).toFile(out));
  return { path: out, ext };
}
