import sharp from 'sharp';
import { processImage, encodeImage, hexToRgb, clampNum, SHARP_INPUT, type ImageResult, encodeImageDansCreneau } from './process.js';
import { runHeavy } from '../../utils/concurrency.js';

/** Miroir horizontal (flop) ou vertical (flip). */
export const mirrorImage = (p: string, dir?: string): Promise<ImageResult> =>
  processImage(p, 'miroir', (img) => (dir === 'vertical' ? img.flip() : img.flop()));

/** Cadre / bordure (couleur, ou transparent pour de simples marges). */
export function borderImage(p: string, opts: { width?: number; color?: string }): Promise<ImageResult> {
  const w = Math.round(clampNum(opts.width, 24, 1, 500));
  const transparent = !opts.color || opts.color.trim().toLowerCase() === 'transparent';
  const bg = transparent ? { r: 0, g: 0, b: 0, alpha: 0 } : { ...hexToRgb(opts.color, { r: 0, g: 0, b: 0 }), alpha: 1 };
  return processImage(
    p,
    'bordure',
    (img) => img.extend({ top: w, bottom: w, left: w, right: w, background: bg }),
    transparent ? { forceFormat: 'png' } : {},
  );
}

/** Coins arrondis (masque SVG, sortie PNG transparente). */
export async function roundedCornersImage(inputPath: string, radius?: number): Promise<ImageResult> {
  const base = sharp(inputPath, SHARP_INPUT).rotate();
  const meta = await base.metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  const r = Math.round(clampNum(radius, Math.round(Math.min(W, H) * 0.1), 0, Math.floor(Math.min(W, H) / 2)));
  const mask = Buffer.from(
    `<svg width="${W}" height="${H}"><rect x="0" y="0" width="${W}" height="${H}" rx="${r}" ry="${r}"/></svg>`,
  );
  // `toBuffer()` porte l'image entiere en memoire : c'est la depense principale, et elle
  // se faisait hors file. `encodeImageDansCreneau` remplace `encodeImage` puisque nous
  // detenons deja la place — le semaphore n'est pas reentrant.
  return runHeavy(async () => {
    const full = await base.ensureAlpha().toBuffer();
    const pipe = sharp(full).composite([{ input: mask, blend: 'dest-in' }]);
    return encodeImageDansCreneau(pipe, 'png', 'coins-arrondis');
  });
}

/** Rogne automatiquement les bords de couleur uniforme. */
export const trimImage = (p: string): Promise<ImageResult> =>
  processImage(p, 'bords-rognes', (img) => img.trim());
