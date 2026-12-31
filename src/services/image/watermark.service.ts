import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { escapeXml, safeColor } from '../../utils/svg.js';
import { SHARP_INPUT } from './process.js';
import type { ImageResult } from './compress.service.js';

export interface WatermarkOptions {
  text: string;
  opacity?: number;
  size?: number;
  color?: string;
}

/** Longueur maximale du filigrane — voir la justification chiffrée dans meme.service.ts. */
const MAX_TEXTE = 300;

/** Superpose un filigrane texte en diagonale au centre de l'image. */
export async function watermarkImage(inputPath: string, opts: WatermarkOptions): Promise<ImageResult> {
  const text = (opts.text ?? '').trim();
  if (!text) throw new AppError('Texte du filigrane requis.', 400);
  // Même coût que sur /meme : 89,8 s de processeur pour 100 000 caractères (autorisés par
  // `fieldSize: 100 Ko`), ramenés à 0,19 s. Ce chiffre vaut sur une GRANDE image : sur une
  // photo 2000x1500 la même charge ne coûte que 0,79 s — le coût tient autant à la taille de
  // l'image qu'à la longueur du texte. Un filigrane réel tient très largement en 300 signes.
  if (text.length > MAX_TEXTE) {
    throw new AppError(`Texte trop long : ${text.length} caractères (maximum ${MAX_TEXTE}).`, 400);
  }

  const img = sharp(inputPath, SHARP_INPUT);
  const meta = await img.metadata();
  const W = meta.width ?? 800;
  const H = meta.height ?? 600;
  const ext = meta.format === 'jpeg' ? 'jpg' : meta.format ?? 'png';

  const fontSize = opts.size && opts.size > 0 ? opts.size : Math.round(Math.min(W, H) / 12);
  const opacity = Math.min(1, Math.max(0, opts.opacity ?? 0.4));
  const color = safeColor(opts.color, '#ffffff');

  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <text x="50%" y="50%" font-family="sans-serif" font-weight="bold" font-size="${fontSize}"
      fill="${color}" fill-opacity="${opacity}" text-anchor="middle" dominant-baseline="middle"
      transform="rotate(-30 ${W / 2} ${H / 2})">${escapeXml(text)}</text>
  </svg>`;

  const out = outputPath(`filigrane.${ext}`);
  await runHeavy(() => img.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).toFile(out));
  return { path: out, ext };
}
