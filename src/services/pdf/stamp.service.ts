import { writeFile } from 'node:fs/promises';
import { rgb, StandardFonts } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { loadPdf } from './load.js';
import { runHeavy } from '../../utils/concurrency.js';

/** En-tête et/ou pied de page texte, centrés, sur toutes les pages. */
export async function addHeaderFooter(
  inputPath: string,
  opts: { header?: string; footer?: string; size?: number },
): Promise<string> {
  // Le refus reste DEHORS : une requête sans texte ne doit pas consommer une place dans la
  // file. Tout ce qui suit — chargement, dessin sur chaque page, sauvegarde — est dedans.
  //
  // La fonction reste `async` bien qu'elle n'attende rien avant le refus : une fonction qui
  // annonce une promesse mais lève SYNCHRONEMENT est un piège pour l'appelant, dont le
  // `.catch()` ne se déclenche pas. Ici l'erreur devient toujours un rejet.
  if (!opts.header && !opts.footer) throw new AppError('Indiquez un en-tête et/ou un pied de page.', 400);
  return runHeavy(() => dessinerEnteteEtPied(inputPath, opts));
}

async function dessinerEnteteEtPied(
  inputPath: string,
  opts: { header?: string; footer?: string; size?: number },
): Promise<string> {
  const doc = await loadPdf(inputPath);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = opts.size && opts.size > 0 ? opts.size : 10;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    if (opts.header) {
      const w = font.widthOfTextAtSize(opts.header, size);
      page.drawText(opts.header, { x: (width - w) / 2, y: height - size - 14, size, font, color: rgb(0, 0, 0) });
    }
    if (opts.footer) {
      const w = font.widthOfTextAtSize(opts.footer, size);
      page.drawText(opts.footer, { x: (width - w) / 2, y: 16, size, font, color: rgb(0, 0, 0) });
    }
  }

  const dest = outputPath('entete-pied.pdf');
  await writeFile(dest, await doc.save());
  return dest;
}

/** Numérotation Bates (juridique) : préfixe + numéro à largeur fixe, en bas à droite. */
export function addBates(
  inputPath: string,
  opts: { prefix?: string; start?: number; digits?: number; size?: number },
): Promise<string> {
  return runHeavy(() => numeroterBates(inputPath, opts));
}

async function numeroterBates(
  inputPath: string,
  opts: { prefix?: string; start?: number; digits?: number; size?: number },
): Promise<string> {
  const doc = await loadPdf(inputPath);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = opts.size && opts.size > 0 ? opts.size : 10;
  const start = opts.start && opts.start >= 0 ? Math.trunc(opts.start) : 1;
  const digits = opts.digits && opts.digits > 0 ? Math.min(12, Math.trunc(opts.digits)) : 6;
  const prefix = (opts.prefix ?? '').slice(0, 40);

  doc.getPages().forEach((page, i) => {
    const label = `${prefix}${String(start + i).padStart(digits, '0')}`;
    const { width } = page.getSize();
    const w = font.widthOfTextAtSize(label, size);
    page.drawText(label, { x: width - w - 24, y: 18, size, font, color: rgb(0, 0, 0) });
  });

  const dest = outputPath('bates.pdf');
  await writeFile(dest, await doc.save());
  return dest;
}
