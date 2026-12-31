import { mkdtemp, open, readdir, rm, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { config } from '../../config/env.js';
import { run, isBinaryAvailable } from '../../utils/exec.js';
import { runHeavy } from '../../utils/concurrency.js';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { ensureGhostscript } from './ghostscript.js';
import { verifierPdfRendu } from './apart.js';
import { SHARP_INPUT } from '../image/process.js';

/** Plafond de pages pour l'OCR : au-delà, on refuse (chaque page = 1 process tesseract lourd). */
const OCR_MAX_PAGES = 100;
const OCR_PPP = 200;
/** Tesseract prend tout autre fichier, SVG compris, pour une liste de chemins d'images à ouvrir. */
const FORMATS_IMAGE = new Set(['jpeg', 'png', 'webp', 'tiff', 'gif']);

function verifierNombreDePages(n: number): void {
  if (n > OCR_MAX_PAGES) {
    throw new AppError(
      `Document trop volumineux pour l'OCR : ${n} pages (maximum ${OCR_MAX_PAGES}). Découpez-le en plusieurs fichiers.`,
      413,
    );
  }
}

/**
 * Pixels de la plus grande page, lus dans les en-têtes, sans décoder. sharp ne lit pas le BMP,
 * que Tesseract accepte.
 */
async function pixelsAnnonces(chemin: string): Promise<number> {
  const fichier = await open(chemin, 'r');
  try {
    const { buffer: o, bytesRead } = await fichier.read(Buffer.alloc(26), 0, 26, 0);
    if (bytesRead === 26 && o.toString('latin1', 0, 2) === 'BM') {
      return Math.abs(o.readInt32LE(18) * o.readInt32LE(22));
    }
  } finally {
    await fichier.close();
  }
  try {
    const lire = (page: number) => sharp(chemin, { ...SHARP_INPUT, limitInputPixels: false, page }).metadata();
    const { width, height, format, pages = 1 } = await lire(0);
    if (!FORMATS_IMAGE.has(format)) throw new Error('format refusé');
    let max = width * height;
    // Tesseract lit toutes les pages d'un TIFF, et chacune a ses propres dimensions.
    if (format === 'tiff') {
      verifierNombreDePages(pages);
      for (let i = 1; i < pages; i += 1) {
        const p = await lire(i);
        max = Math.max(max, p.width * p.height);
      }
    }
    return max;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Image illisible. Formats acceptés : JPG, PNG, WebP, TIFF, GIF et BMP.', 415);
  }
}

/** Tesseract décode l'image entière en mémoire : on refuse les géantes avant de le lancer. */
async function refuserImageGeante(chemin: string): Promise<void> {
  if (await pixelsAnnonces(chemin) > SHARP_INPUT.limitInputPixels) {
    throw new AppError(
      `Image trop grande pour l'OCR (maximum ${SHARP_INPUT.limitInputPixels / 1_000_000} mégapixels). Réduisez ses dimensions, puis réessayez.`,
      413,
    );
  }
}

/**
 * OCR : transforme une image ou un PDF scanné en PDF recherchable (Tesseract).
 * Un PDF est d'abord rastérisé page par page (Ghostscript), chaque page est
 * océrisée, puis les PDF résultants sont fusionnés.
 */
export async function ocrToPdf(inputPath: string, mimetype: string, lang = 'eng'): Promise<string> {
  if (!/^[a-z]{3}(\+[a-z]{3})*$/.test(lang)) {
    throw new AppError('Langue OCR invalide (ex. eng, fra, eng+fra).', 400);
  }
  const isPdf = mimetype === 'application/pdf' || mimetype === 'application/octet-stream';
  const isImage = mimetype.startsWith('image/');
  if (!isPdf && !isImage) throw new AppError('Fournissez une image ou un PDF.', 415);

  // Refus avant tout lancement. Un PDF est d'abord transformé en images : on mesure ses pages.
  if (isImage) await refuserImageGeante(inputPath);
  else await verifierPdfRendu(inputPath, OCR_PPP, OCR_MAX_PAGES);

  const tess = config.tesseract.bin;
  if (!(await isBinaryAvailable(tess))) {
    throw new AppError(
      `Tesseract introuvable ("${tess}"). Installez-le (apt install tesseract-ocr) ou ajustez TESSERACT_BIN.`,
      503,
    );
  }

  const workdir = await mkdtemp(path.join(config.dirs.output, 'ocr-'));
  try {
    let images: string[];
    if (isPdf) {
      const gs = await ensureGhostscript();
      const pattern = path.join(workdir, 'p-%03d.png');
      await run(gs, [
        '-sDEVICE=png16m', `-r${OCR_PPP}`, '-dNOPAUSE', '-dQUIET', '-dBATCH', '-dSAFER',
        `-sOutputFile=${pattern}`, inputPath,
      ], { timeoutMs: 180_000 });
      images = (await readdir(workdir)).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(workdir, f));
    } else {
      images = [inputPath];
    }
    if (images.length === 0) throw new AppError('Aucune page à traiter.', 422);

    const merged = await PDFDocument.create();
    for (let i = 0; i < images.length; i += 1) {
      // Une page de PDF peut elle aussi être immense une fois convertie en image.
      if (isPdf) await refuserImageGeante(images[i]!);
      const base = path.join(workdir, `out-${i}`);
      // tesseract <image> <outbase> -l <lang> pdf  ->  <outbase>.pdf
      await run(tess, [images[i]!, base, '-l', lang, 'pdf'], { timeoutMs: 180_000 });
      const doc = await PDFDocument.load(await readFile(`${base}.pdf`));
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
    }

    const out = outputPath('ocr.pdf');
    // La boucle ci-dessus ne peut PAS être mise en file d'un bloc : elle appelle `run()` à
    // chaque tour, et `run()` prend déjà un créneau — l'englober attendrait 45 secondes puis
    // rendrait un 503. La restructurer (séparer la boucle tesseract de la fusion) demanderait
    // de mémoriser les PDF intermédiaires ; ce n'est pas fait ici, et c'est assumé.
    //
    // Ce qu'on borne en revanche, c'est le `save()` final : sur cent pages, la sérialisation
    // pdf-lib est synchrone et gèle l'event loop — le dépôt a déjà mesuré 40 s sur ce chemin.
    // `run()` a relâché son créneau, celui-ci est donc successif et non imbriqué.
    await runHeavy(async () => writeFile(out, await merged.save()));
    return out;
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
