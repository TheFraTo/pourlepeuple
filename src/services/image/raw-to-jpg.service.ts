import { mkdtemp, readdir, rm, copyFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../../config/env.js';
import { run } from '../../utils/exec.js';
import { runHeavy } from '../../utils/concurrency.js';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from './process.js';
import type { ImageResult } from './compress.service.js';

const RAW_EXT = new Set([
  '.cr2', '.cr3', '.nef', '.arw', '.dng', '.raf', '.rw2', '.orf', '.pef', '.srw', '.raw', '.x3f', '.3fr', '.kdc',
]);

/** Décode une photo RAW (dcraw) et la convertit en JPG (sharp). */
export async function rawToJpg(inputPath: string, originalName: string, quality = 90): Promise<ImageResult> {
  const ext = path.extname(originalName).toLowerCase();
  // `ext &&` rendait le contrôle sautable : une chaîne vide est falsy, donc un fichier SANS
  // extension traversait la liste blanche et atteignait dcraw — un binaire C externe — avec
  // un contenu arbitraire. Le repli `in${ext || '.raw'}` plus bas le déguisait même en RAW.
  if (!RAW_EXT.has(ext)) {
    throw new AppError(
      ext
        ? `Extension RAW non reconnue : "${ext}".`
        : "Extension manquante : le nom du fichier doit porter son extension RAW (.cr2, .nef, .arw…).",
      415,
    );
  }

  const bin = config.dcraw.bin;
  const dir = await mkdtemp(path.join(config.dirs.output, 'raw-'));
  try {
    const src = path.join(dir, `in${ext || '.raw'}`);
    await copyFile(inputPath, src);

    try {
      // -T : sortie TIFF · -w : balance des blancs boîtier · -q 3 : interpolation de qualité
      await run(bin, ['-T', '-w', '-q', '3', src], { timeoutMs: 180_000 });
    } catch (err) {
      if ((err as { code?: string }).code === 'ENOENT') {
        throw new AppError(`dcraw introuvable ("${bin}"). Installez-le (apt install dcraw) ou ajustez DCRAW_BIN.`, 503);
      }
      throw new AppError('Décodage RAW impossible (format non pris en charge ?).', 422);
    }

    const tiff = (await readdir(dir)).find((f) => /\.tiff?$/i.test(f) && f !== path.basename(src));
    if (!tiff) throw new AppError('Aucune image décodée depuis le fichier RAW.', 422);

    const out = outputPath('converti.jpg');
    // Second creneau, apres celui que `run(dcraw)` a deja pris ET RELACHE : le
    // `finally` de `run` libere la place avant que sa promesse ne se resolve, donc les
    // deux acquisitions sont successives et ne peuvent pas s'interbloquer. Envelopper la
    // fonction entiere, en revanche, bloquerait 45 s puis rendrait un 503.
    await runHeavy(() => sharp(path.join(dir, tiff), SHARP_INPUT)
      .jpeg({ quality, mozjpeg: true }).toFile(out));
    return { path: out, ext: 'jpg' };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
