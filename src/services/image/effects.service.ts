import sharp from 'sharp';
import { processImage, encodeImage, encodeImageDansCreneau, clampNum, SHARP_INPUT, type ImageResult } from './process.js';
import { runHeavy } from '../../utils/concurrency.js';

/** Flou gaussien (sigma). */
export const blurImage = (p: string, sigma?: number): Promise<ImageResult> =>
  processImage(p, 'flou', (img) => img.blur(clampNum(sigma, 6, 0.3, 100)));

/** Netteté (accentuation). */
export const sharpenImage = (p: string, sigma?: number): Promise<ImageResult> =>
  processImage(p, 'nettete', (img) => img.sharpen({ sigma: clampNum(sigma, 2, 0.3, 10) }));

/** Filtre médian (réduit le bruit). */
export const medianImage = (p: string, size?: number): Promise<ImageResult> =>
  processImage(p, 'median', (img) => img.median(Math.round(clampNum(size, 3, 1, 15))));

/** Pixelisation : sous-échantillonnage puis sur-échantillonnage au plus proche. */
export async function pixelateImage(inputPath: string, blocks?: number): Promise<ImageResult> {
  const base = sharp(inputPath, SHARP_INPUT).rotate();
  const meta = await base.metadata();
  const W = meta.width ?? 256;
  const H = meta.height ?? 256;
  const small = Math.round(clampNum(blocks, 24, 4, 256));
  // Le creneau part du DECODAGE, pas du seul encodage : `toBuffer()` porte l'image
  // entiere en memoire, c'est la depense principale. `encodeImageDansCreneau` remplace
  // `encodeImage` parce que nous detenons deja la place — le semaphore n'est pas reentrant.
  return runHeavy(async () => {
    const tiny = await base.resize(small, null, { kernel: 'nearest' }).toBuffer();
    const pipe = sharp(tiny).resize(W, H, { kernel: 'nearest' });
    return encodeImageDansCreneau(pipe, meta.format, 'pixelise');
  });
}

/** Flou localisé : floute uniquement une zone rectangulaire. */
export async function blurRegionImage(
  inputPath: string,
  region: { x?: number; y?: number; w?: number; h?: number; sigma?: number },
): Promise<ImageResult> {
  const base = sharp(inputPath, SHARP_INPUT).rotate();
  const meta = await base.metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  const left = Math.round(clampNum(region.x, 0, 0, Math.max(0, W - 1)));
  const top = Math.round(clampNum(region.y, 0, 0, Math.max(0, H - 1)));
  const width = Math.round(clampNum(region.w, Math.floor(W / 3), 1, W - left));
  const height = Math.round(clampNum(region.h, Math.floor(H / 3), 1, H - top));

  // Trois materialisations d'image successives (`full`, `blurred`, puis la composition)
  // se faisaient hors de toute file ; seul l'encodage final y entrait. On enveloppe le tout.
  return runHeavy(async () => {
    const full = await base.toBuffer();
    const blurred = await sharp(full)
      .extract({ left, top, width, height })
      .blur(clampNum(region.sigma, 12, 1, 100))
      .toBuffer();
    const pipe = sharp(full).composite([{ input: blurred, left, top }]);
    return encodeImageDansCreneau(pipe, meta.format, 'flou-zone');
  });
}
