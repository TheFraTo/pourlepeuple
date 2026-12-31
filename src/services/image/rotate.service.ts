import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from './process.js';
import type { ImageResult } from './compress.service.js';

/** Fait pivoter une image de `angle` degrés (sens horaire). */
export async function rotateImage(inputPath: string, angle = 90): Promise<ImageResult> {
  if (!Number.isFinite(angle)) throw new AppError('Angle invalide.', 400);

  const img = sharp(inputPath, SHARP_INPUT);
  const meta = await img.metadata();
  const ext = meta.format === 'jpeg' ? 'jpg' : meta.format ?? 'png';
  const out = outputPath(`pivote.${ext}`);

  // Fond transparent pour les angles non multiples de 90 (ignoré en JPEG).
  await runHeavy(() => img.rotate(angle, { background: { r: 255, g: 255, b: 255, alpha: 0 } }).toFile(out));
  return { path: out, ext };
}
