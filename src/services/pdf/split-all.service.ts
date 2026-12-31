import { createWriteStream } from 'node:fs';
import archiver from 'archiver';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';

/** Plafond plus élevé : éclater un livre en pages est un usage légitime. */
const SPLIT_ALL_MAX_PAGES = 1000;

/** Éclate un PDF en un fichier par page, regroupés dans une archive ZIP. */
export async function splitAllPdf(inputPath: string): Promise<string> {
  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  if (total > SPLIT_ALL_MAX_PAGES) throw new AppError(`Document trop volumineux : ${total} pages (maximum ${SPLIT_ALL_MAX_PAGES}).`, 413);

  const zipPath = outputPath('pages.zip');
  const archive = archiver('zip', { zlib: { level: 9 } });
  const output = createWriteStream(zipPath);

  const done = new Promise<void>((resolve, reject) => {
    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);
  });

  archive.pipe(output);

  const pad = String(total).length;
  await runHeavy(async () => {
    for (let i = 0; i < total; i += 1) {
      const one = await PDFDocument.create();
      const [page] = await one.copyPages(src, [i]);
      one.addPage(page);
      const buf = Buffer.from(await one.save());
      archive.append(buf, { name: `page-${String(i + 1).padStart(pad, '0')}.pdf` });
    }

    await archive.finalize();
    await done;
  });
  return zipPath;
}
