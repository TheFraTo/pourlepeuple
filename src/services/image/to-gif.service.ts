import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from './process.js';

// gifenc est un paquet dual CJS/ESM sans champ "exports" : selon le runtime (Node natif
// vs Vite/Vitest), la résolution des exports nommés diffère. On force le build CJS via
// createRequire pour un chargement fiable dans les deux environnements.
const { GIFEncoder, quantize, applyPalette } = createRequire(import.meta.url)('gifenc') as typeof import('gifenc')['default'];

export interface GifOptions {
  delay?: number;
  width?: number;
}

/** Assemble plusieurs images en un GIF animé (cadence et largeur réglables). */
export async function imagesToGif(inputPaths: string[], opts: GifOptions = {}): Promise<string> {
  if (inputPaths.length < 2) throw new AppError('Au moins 2 images sont requises pour un GIF animé.', 400);
  const delay = Math.min(5000, Math.max(20, opts.delay ?? 500));

  // Dimensions communes = celles de la 1re image (mise à l'échelle si width fourni).
  const meta = await sharp(inputPaths[0]!, SHARP_INPUT).metadata();
  let W = meta.width ?? 480;
  let H = meta.height ?? 360;
  if (opts.width && opts.width > 0) {
    const scale = opts.width / W;
    W = Math.round(opts.width);
    H = Math.max(1, Math.round(H * scale));
  }
  if (W * H > 4_000_000) throw new AppError('Image trop grande pour un GIF (réduisez la largeur).', 400);

  // UN créneau pour toute la boucle, jamais un par image : une animation de vingt photos
  // réserverait sinon vingt fois sa place et bloquerait les autres visiteurs à chaque tour.
  // La quantification et l'application de palette sont du JavaScript pur sur des tampons
  // RGBA entiers : elles pèsent autant que le décodage et restent donc dedans.
  const enc = await runHeavy(async () => {
    const e = GIFEncoder();
    for (const p of inputPaths) {
      const { data } = await sharp(p, SHARP_INPUT)
        .resize(W, H, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const palette = quantize(rgba, 256);
      const index = applyPalette(rgba, palette);
      e.writeFrame(index, W, H, { palette, delay });
    }
    e.finish();
    return e;
  });

  const out = outputPath('anime.gif');
  await writeFile(out, Buffer.from(enc.bytes()));
  return out;
}
