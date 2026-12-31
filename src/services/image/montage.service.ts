import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { clampNum, mapLimit, SHARP_INPUT } from './process.js';
import { zipBuffers } from './_zip.js';

// Au plus N décodages/redimensionnements libvips en parallèle dans une seule requête
// (une planche de 20 images ne lance plus 20 pipelines d'un coup → RAM bornée).
const TILE_CONCURRENCY = 3;

/** Planche contact : mosaïque de plusieurs images sur une grille → PNG. */
export async function contactSheet(inputPaths: string[], opts: { cols?: number; thumb?: number } = {}): Promise<string> {
  const cols = Math.round(clampNum(opts.cols, 4, 1, 10));
  const thumb = Math.round(clampNum(opts.thumb, 220, 60, 600));
  const gap = 8;
  const out = outputPath('planche-contact.png');
  // UN SEUL créneau, pris dès le premier décodage. Auparavant il n'entourait que
  // l'assemblage : les N décodages, de loin le plus coûteux, se faisaient hors de toute
  // file. La couverture était inversée — le cher dehors, le bon marché dedans.
  // `mapLimit` reste la borne INTÉRIEURE (trois décodages simultanés au plus dans cette
  // requête) ; elle borne le parallélisme interne, la file borne les requêtes entre elles.
  await runHeavy(async () => {
    const thumbs = await mapLimit(inputPaths, TILE_CONCURRENCY, (p) =>
      sharp(p, SHARP_INPUT).rotate().resize(thumb, thumb, { fit: 'cover' }).png().toBuffer(),
    );
    const rows = Math.ceil(thumbs.length / cols);
    const W = cols * thumb + (cols + 1) * gap;
    const H = rows * thumb + (rows + 1) * gap;
    const composites = thumbs.map((data, i) => ({
      input: data,
      left: gap + (i % cols) * (thumb + gap),
      top: gap + Math.floor(i / cols) * (thumb + gap),
    }));
    return sharp({ create: { width: W, height: H, channels: 3, background: { r: 251, g: 247, b: 239 } } })
      .composite(composites)
      .png()
      .toFile(out);
  });
  return out;
}

/** Sprite sheet horizontal + feuille CSS, livrés en ZIP. */
export async function spriteSheet(inputPaths: string[], opts: { size?: number } = {}): Promise<string> {
  const size = Math.round(clampNum(opts.size, 64, 16, 512));
  // Même correction que pour la planche contact : le créneau part du premier décodage.
  // Il rend aussi le NOMBRE de tuiles, car la feuille de style qui suit en dépend — et
  // elle n'a aucune raison d'occuper une place dans la file, ce n'est que du texte.
  const { spritePng, n } = await runHeavy(async () => {
    const tiles = await mapLimit(inputPaths, TILE_CONCURRENCY, (p) =>
      sharp(p, SHARP_INPUT)
        .rotate()
        .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer(),
    );
    const W = size * tiles.length || size;
    const composites = tiles.map((data, i) => ({ input: data, left: i * size, top: 0 }));
    const png = await sharp({ create: { width: W, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(composites)
      .png()
      .toBuffer();
    return { spritePng: png, n: tiles.length };
  });
  const css = Array.from({ length: n })
    .map((_, i) => `.sprite-${i} { width:${size}px; height:${size}px; background:url('sprite.png') -${i * size}px 0 no-repeat; }`)
    .join('\n');
  return zipBuffers(
    [
      { name: 'sprite.png', data: spritePng },
      { name: 'sprite.css', data: Buffer.from(`${css}\n`, 'utf8') },
    ],
    'sprite.zip',
  );
}
