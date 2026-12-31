import sharp, { type Sharp } from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { processImage, SHARP_INPUT, type ImageResult } from './process.js';

/** Optimiseur agressif : ré-encode à qualité réduite (et palette PNG) pour un poids minimal. */
export async function optimizeImage(inputPath: string): Promise<ImageResult> {
  const img = sharp(inputPath, SHARP_INPUT).rotate();
  const meta = await img.metadata();
  let pipe: Sharp;
  let ext: string;
  switch (meta.format) {
    case 'png':
      pipe = img.png({ compressionLevel: 9, palette: true, quality: 72 });
      ext = 'png';
      break;
    case 'webp':
      pipe = img.webp({ quality: 70 });
      ext = 'webp';
      break;
    default:
      pipe = img.jpeg({ quality: 72, mozjpeg: true });
      ext = 'jpg';
      break;
  }
  const out = outputPath(`optimise.${ext}`);
  await runHeavy(() => pipe.toFile(out));
  return { path: out, ext };
}

type Matrix3x3 = [[number, number, number], [number, number, number], [number, number, number]];
const COLORBLIND: Record<string, Matrix3x3> = {
  protanopia: [
    [0.567, 0.433, 0],
    [0.558, 0.442, 0],
    [0, 0.242, 0.758],
  ],
  deuteranopia: [
    [0.625, 0.375, 0],
    [0.7, 0.3, 0],
    [0, 0.3, 0.7],
  ],
  tritanopia: [
    [0.95, 0.05, 0],
    [0, 0.433, 0.567],
    [0, 0.475, 0.525],
  ],
};

/** Simule une forme de daltonisme (protanopie, deutéranopie, tritanopie). */
export function daltonismImage(p: string, type?: string): Promise<ImageResult> {
  const key = type && COLORBLIND[type] ? type : 'deuteranopia';
  return processImage(p, `daltonisme-${key}`, (img) => img.recomb(COLORBLIND[key]!));
}
