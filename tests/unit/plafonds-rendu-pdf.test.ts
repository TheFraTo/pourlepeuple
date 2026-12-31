import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';

/**
 * Transformer un PDF en images coûte selon la surface des pages, pas selon le poids du fichier.
 * `run` est remplacé : un refus n'a de valeur que si Ghostscript n'est jamais lancé.
 */
const run = vi.hoisted(() => vi.fn(async () => { throw new Error('programme lancé'); }));
vi.mock('../../src/utils/exec.js', () => ({ run, isBinaryAvailable: async () => true }));
const { pdfToImages } = await import('../../src/services/pdf/to-images.service.js');
const { pdfToPptx } = await import('../../src/services/pdf/to-pptx.service.js');
const { comparePdfs } = await import('../../src/services/pdf/compare.service.js');
const { ocrToPdf } = await import('../../src/services/pdf/ocr.service.js');

async function pdf(pages: number, cote: [number, number], uniteUtilisateur?: number): Promise<string> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) {
    const page = doc.addPage(cote);
    if (uniteUtilisateur) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(uniteUtilisateur));
  }
  const p = outputPath('plafond.pdf');
  await writeFile(p, await doc.save());
  return p;
}
const A4: [number, number] = [595, 842];
const outils: Array<[string, (p: string) => Promise<string>]> = [
  ['PDF en images', (p) => pdfToImages(p, { dpi: 600 })],
  ['PDF en PowerPoint', (p) => pdfToPptx(p, { dpi: 300 })],
  ['Comparer', (p) => comparePdfs(p, p)],
  ['OCR', (p) => ocrToPdf(p, 'application/pdf')],
];
beforeAll(ensureDirs);
beforeEach(() => { run.mockClear(); });

describe.each(outils)('%s : refus avant de lancer le rendu', (_nom, outil) => {
  it.each([
    ['page immense', () => pdf(1, [14_400, 14_400])],
    ['page agrandie par UserUnit', () => pdf(1, A4, 50)],
    ['trop de pages', () => pdf(600, A4)],
  ])('%s', async (_cas, faire) => {
    await expect(outil(await faire())).rejects.toMatchObject({ statusCode: 413 });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ['UserUnit', PDFName.of('x')],
    ['MediaBox', PDFNumber.of(3)],
  ])('explique un PDF dont %s est illisible', async (cle, valeur) => {
    const doc = await PDFDocument.create();
    doc.addPage(A4).node.set(PDFName.of(cle), valeur);
    const p = outputPath('abime.pdf');
    await writeFile(p, await doc.save());
    await expect(outil(p)).rejects.toMatchObject({ statusCode: 422 });
  });

  it('laisse passer un document ordinaire', async () => {
    await expect(outil(await pdf(3, A4))).rejects.not.toMatchObject({ statusCode: 413 });
    expect(run).toHaveBeenCalled();
  });
});

it('PDF en images : la surface totale compte aussi', async () => {
  await expect(pdfToImages(await pdf(120, A4), { dpi: 600 })).rejects.toMatchObject({ statusCode: 413 });
  await expect(pdfToImages(await pdf(120, A4), { dpi: 150 })).rejects.not.toMatchObject({ statusCode: 413 });
});
