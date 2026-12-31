import sharp from 'sharp';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { processImage, encodeImage, encodeImageDansCreneau, hexToRgb, clampNum, type ImageResult } from './process.js';

/** Plafond de pixels : la boucle pixel-par-pixel tourne sur le thread principal. */
const MAX_PIXELS = 100_000_000;

/** Aplatit la transparence sur un fond couleur. */
export const flattenTransparencyImage = (p: string, color?: string): Promise<ImageResult> =>
  processImage(p, 'fond-aplati', (img) => img.flatten({ background: hexToRgb(color, { r: 255, g: 255, b: 255 }) }));

/** Extrait un canal (rouge, vert, bleu ou alpha) en niveaux de gris. */
export function extractChannelImage(p: string, channel?: string): Promise<ImageResult> {
  const ch = (['red', 'green', 'blue', 'alpha'] as const).includes(channel as never)
    ? (channel as 'red' | 'green' | 'blue' | 'alpha')
    : 'red';
  return processImage(p, `canal-${ch}`, (img) => img.ensureAlpha().extractChannel(ch), { forceFormat: 'png' });
}

/** Remplace une couleur (avec tolérance) par une autre, ou la rend transparente. */
export async function replaceColorImage(
  inputPath: string,
  opts: { from?: string; to?: string; tolerance?: number; transparent?: boolean },
): Promise<ImageResult> {
  const from = hexToRgb(opts.from, { r: 255, g: 255, b: 255 });
  const to = hexToRgb(opts.to, { r: 0, g: 0, b: 0 });
  const tol = Math.round(clampNum(opts.tolerance, 30, 0, 255));

  // Garde-fou avant le décodage complet : on rejette les images démesurées (DoS mémoire/CPU)
  // sur une petite machine. metadata() reste très léger (ne décode pas les pixels).
  const meta = await sharp(inputPath, { failOn: 'error', limitInputPixels: MAX_PIXELS }).metadata();
  if ((meta.width ?? 0) * (meta.height ?? 0) > MAX_PIXELS) {
    throw new AppError(`Image trop volumineuse : maximum ${MAX_PIXELS / 1_000_000} mégapixels.`, 413);
  }

  return runHeavy(async () => {
    const { data, info } = await sharp(inputPath, { failOn: 'error', limitInputPixels: MAX_PIXELS })
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const ch = info.channels;
    for (let i = 0; i + ch - 1 < data.length; i += ch) {
      if (
        Math.abs(data[i]! - from.r) <= tol &&
        Math.abs(data[i + 1]! - from.g) <= tol &&
        Math.abs(data[i + 2]! - from.b) <= tol
      ) {
        if (opts.transparent) {
          data[i + 3] = 0;
        } else {
          data[i] = to.r;
          data[i + 1] = to.g;
          data[i + 2] = to.b;
        }
      }
    }

    const pipe = sharp(data, { raw: { width: info.width, height: info.height, channels: ch } });
    // Variante SANS creneau : on est deja dans un runHeavy. La boucle de pixels ci-dessus
    // est le vrai cout de cette fonction, c'est elle qu'il faut garder sous la file — mais
    // redemander un creneau ici bloquerait sur un creneau que nous detenons nous-memes.
    return encodeImageDansCreneau(pipe, 'png', 'couleur-remplacee');
  });
}
