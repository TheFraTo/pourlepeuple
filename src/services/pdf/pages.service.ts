import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';

/** Plafond de pages pour protéger le serveur (pdf-lib charge tout en mémoire). */
const MAX_PAGES = 500;

async function save(doc: PDFDocument, name: string): Promise<string> {
  const dest = outputPath(name);
  await writeFile(dest, await doc.save());
  return dest;
}

/** Inverse l'ordre des pages d'un PDF. */
export async function reversePdf(inputPath: string): Promise<string> {
  const src = await loadPdf(inputPath);
  const n = src.getPageCount();
  if (n > MAX_PAGES) throw new AppError(`Document trop volumineux : ${n} pages (maximum ${MAX_PAGES}).`, 413);
  return runHeavy(async () => {
    const out = await PDFDocument.create();
    const idx = Array.from({ length: n }, (_, i) => n - 1 - i);
    const pages = await out.copyPages(src, idx);
    pages.forEach((p) => out.addPage(p));
    return save(out, 'inverse.pdf');
  });
}

/** Extrait les pages impaires (1,3,5…) ou paires (2,4,6…). */
export async function evenOddPdf(inputPath: string, which: 'odd' | 'even'): Promise<string> {
  const src = await loadPdf(inputPath);
  const n = src.getPageCount();
  if (n > MAX_PAGES) throw new AppError(`Document trop volumineux : ${n} pages (maximum ${MAX_PAGES}).`, 413);
  const idx: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const human = i + 1;
    if (which === 'odd' && human % 2 === 1) idx.push(i);
    if (which === 'even' && human % 2 === 0) idx.push(i);
  }
  if (!idx.length) throw new AppError(`Aucune page ${which === 'odd' ? 'impaire' : 'paire'} dans ce PDF.`, 400);
  return runHeavy(async () => {
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, idx);
    pages.forEach((p) => out.addPage(p));
    return save(out, which === 'odd' ? 'impaires.pdf' : 'paires.pdf');
  });
}

/** Duplique chaque page `times` fois (2 à 20). */
export async function duplicatePdf(inputPath: string, times: number): Promise<string> {
  const t = Math.max(2, Math.min(20, Number.isFinite(times) ? Math.trunc(times) : 2));
  const src = await loadPdf(inputPath);
  const n = src.getPageCount();
  if (n * t > MAX_PAGES) throw new AppError(`Résultat trop volumineux : ${n * t} pages (maximum ${MAX_PAGES}).`, 413);
  return runHeavy(async () => {
    const idx: number[] = [];
    for (let i = 0; i < n; i += 1) for (let k = 0; k < t; k += 1) idx.push(i);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, idx);
    pages.forEach((p) => out.addPage(p));
    return save(out, 'duplique.pdf');
  });
}

/** Ajoute une page blanche à la position 1-based (défaut : à la fin). */
export async function addBlankPage(inputPath: string, position?: number): Promise<string> {
  const doc = await loadPdf(inputPath);
  const n = doc.getPageCount();
  if (n > MAX_PAGES) throw new AppError(`Document trop volumineux : ${n} pages (maximum ${MAX_PAGES}).`, 413);
  const { width, height } = doc.getPage(0).getSize();
  const at = position && position >= 1 && position <= n + 1 ? position - 1 : n;
  return runHeavy(async () => {
    doc.insertPage(at, [width, height]);
    return save(doc, 'avec-page-blanche.pdf');
  });
}

/** Insère le PDF `insertPath` dans `basePath` après `afterPage` pages (0 = au tout début). */
export async function insertPdf(basePath: string, insertPath: string, afterPage: number): Promise<string> {
  const base = await loadPdf(basePath);
  const ins = await loadPdf(insertPath);
  const total = base.getPageCount() + ins.getPageCount();
  if (total > MAX_PAGES) throw new AppError(`Résultat trop volumineux : ${total} pages (maximum ${MAX_PAGES}).`, 413);
  const at = Math.max(0, Math.min(base.getPageCount(), Number.isFinite(afterPage) ? Math.trunc(afterPage) : base.getPageCount()));
  return runHeavy(async () => {
    const copied = await base.copyPages(ins, ins.getPageIndices());
    copied.forEach((p, k) => base.insertPage(at + k, p));
    return save(base, 'insere.pdf');
  });
}
