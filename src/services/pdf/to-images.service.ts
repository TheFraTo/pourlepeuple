import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import archiver from 'archiver';
import { config } from '../../config/env.js';
import { run } from '../../utils/exec.js';
import { outputPath } from '../../utils/tmp.js';
import { clampInt } from '../../utils/parse.js';
import { AppError } from '../../utils/errors.js';
import { ensureGhostscript } from './ghostscript.js';
import { verifierPdfRendu } from './apart.js';

const MAX_PAGES = 500;

export interface ToImagesOptions {
  dpi?: number;
  quality?: number;
}

/** Rend chaque page d'un PDF en JPG (Ghostscript) et renvoie un ZIP. */
export async function pdfToImages(inputPath: string, opts: ToImagesOptions = {}): Promise<string> {
  // Ghostscript ne sait pas refuser proprement : il sort en code 0 sur un PDF protege.
  const dpi = clampInt(opts.dpi, 150, 36, 600);
  await verifierPdfRendu(inputPath, dpi, MAX_PAGES);
  const gs = await ensureGhostscript();
  const quality = clampInt(opts.quality, 90, 1, 100);

  const dir = await mkdtemp(path.join(config.dirs.output, 'pdf2img-'));
  try {
    const pattern = path.join(dir, 'page-%03d.jpg');
    await run(gs, [
      '-sDEVICE=jpeg', `-r${dpi}`, `-dJPEGQ=${quality}`,
      '-dNOPAUSE', '-dQUIET', '-dBATCH', '-dSAFER',
      `-sOutputFile=${pattern}`, inputPath,
    ], { timeoutMs: 180_000 });

    const files = (await readdir(dir)).filter((f) => f.endsWith('.jpg')).sort();
    if (files.length === 0) throw new AppError('Aucune page n’a pu être rendue.', 422);

    const zipPath = outputPath('images.zip');
    const archive = archiver('zip', { zlib: { level: 9 } });
    const output = createWriteStream(zipPath);
    const done = new Promise<void>((resolve, reject) => {
      output.on('close', () => resolve());
      output.on('error', reject);
      archive.on('error', reject);
    });
    archive.pipe(output);
    for (const f of files) archive.file(path.join(dir, f), { name: f });
    await archive.finalize();
    await done;
    return zipPath;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
