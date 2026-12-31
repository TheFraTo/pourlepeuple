import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pixelmatch from 'pixelmatch';
import { PDFDocument } from 'pdf-lib';
import { config } from '../../config/env.js';
import { run } from '../../utils/exec.js';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { ensureGhostscript } from './ghostscript.js';
import { verifierPdfRendu } from './apart.js';
import { SHARP_INPUT } from '../image/process.js';
import { dessinerImage, incorporerOpaque } from './incorporer-png.js';

async function rasterize(gs: string, pdf: string, dir: string, prefix: string): Promise<string[]> {
  const pattern = path.join(dir, `${prefix}-%03d.png`);
  await run(gs, [
    '-sDEVICE=png16m', `-r${COMPARE_PPP}`, '-dNOPAUSE', '-dQUIET', '-dBATCH', '-dSAFER',
    `-sOutputFile=${pattern}`, pdf,
  ], { timeoutMs: 180_000 });
  return (await readdir(dir))
    .filter((f) => f.startsWith(`${prefix}-`) && f.endsWith('.png'))
    .sort()
    .map((f) => path.join(dir, f));
}

/** Plafond de pages pour la comparaison (rastérisation + pixelmatch très coûteux). */
const COMPARE_MAX_PAGES = 200;
const COMPARE_PPP = 120;

/**
 * Cadre commun aux deux pages à comparer. 413 s'il dépasse la limite commune du projet.
 *
 * C'est bien le CADRE qu'il faut borner, et pas chaque page : trois tampons RGBA de cette
 * taille sont en mémoire en même temps, et une page très large face à une page très haute
 * donne un cadre immense alors que chacune est petite.
 */
export function cadreCommun(
  a: { width: number; height: number },
  b: { width: number; height: number },
): { W: number; H: number } {
  const W = Math.max(a.width, b.width);
  const H = Math.max(a.height, b.height);
  if (W * H > SHARP_INPUT.limitInputPixels) {
    throw new AppError('Ces pages sont trop grandes pour être comparées : au-delà d’environ 2 m sur 2 m.', 413);
  }
  return { W, H };
}

/** Compare deux PDF page à page et produit un PDF surlignant les différences (rouge). */
export async function comparePdfs(pdfA: string, pdfB: string): Promise<string> {
  // Vérifié AVANT toute transformation en images, bien plus coûteuse. Un seul document à la
  // fois en mémoire.
  for (const pdf of [pdfA, pdfB]) await verifierPdfRendu(pdf, COMPARE_PPP, COMPARE_MAX_PAGES);

  const gs = await ensureGhostscript();
  const dir = await mkdtemp(path.join(config.dirs.output, 'cmp-'));
  try {
    const pagesA = await rasterize(gs, pdfA, dir, 'a');
    const pagesB = await rasterize(gs, pdfB, dir, 'b');
    const n = Math.min(pagesA.length, pagesB.length);
    if (n === 0) throw new AppError('Aucune page à comparer.', 422);
    // Ceinture + bretelles : on garde le contrôle après raster (au cas où le rendu produit plus de pages).
    if (Math.max(pagesA.length, pagesB.length) > COMPARE_MAX_PAGES) {
      throw new AppError(`Comparaison trop volumineuse : maximum ${COMPARE_MAX_PAGES} pages.`, 413);
    }

    // La rasterisation ci-dessus est passee par `run()`, qui a pris puis RELACHE son
    // creneau : celui-ci est donc un second creneau successif, jamais imbrique.
    //
    // Tout ce bloc etait hors file : jusqu'a 200 pages, chacune decodee DEUX fois en RGBA
    // brut (quatre octets par pixel), comparee pixel a pixel puis re-encodee en PNG, et
    // enfin un `save()` pdf-lib synchrone. C'est le traitement le plus long de la
    // plateforme, et rien ne le bornait.
    //
    // L'enveloppe s'arrete avant le `finally` : purger le repertoire temporaire n'a aucune
    // raison d'occuper une place dans la file.
    return await runHeavy(async () => {
      const out = await PDFDocument.create();
      for (let i = 0; i < n; i += 1) {
        // Dimensions seules, sans limite : c'est `cadreCommun` qui refuse, avec un vrai message.
        const { W, H } = cadreCommun(
          await sharp(pagesA[i]!, { ...SHARP_INPUT, limitInputPixels: false }).metadata(),
          await sharp(pagesB[i]!, { ...SHARP_INPUT, limitInputPixels: false }).metadata(),
        );

        const aBuf = await sharp(pagesA[i]!, SHARP_INPUT).resize(W, H, { fit: 'contain', background: '#ffffff' }).ensureAlpha().raw().toBuffer();
        const bBuf = await sharp(pagesB[i]!, SHARP_INPUT).resize(W, H, { fit: 'contain', background: '#ffffff' }).ensureAlpha().raw().toBuffer();

        const diff = Buffer.alloc(W * H * 4);
        pixelmatch(aBuf, bBuf, diff, W, H, { threshold: 0.1, alpha: 0.4, diffColor: [255, 0, 0] });

        const img = await incorporerOpaque(out, sharp(diff, { raw: { width: W, height: H, channels: 4 } }).removeAlpha());
        const page = out.addPage([W, H]);
        dessinerImage(page, img, { x: 0, y: 0, width: W, height: H });
      }

      const dest = outputPath('comparaison.pdf');
      await writeFile(dest, await out.save());
      return dest;
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
