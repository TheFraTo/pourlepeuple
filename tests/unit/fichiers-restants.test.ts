import { readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import { config } from '../../src/config/env.js';
import { addBates, addHeaderFooter, fillPdfForm, refuserSiProtege, splitAllPdf } from '../../src/services/pdf/apart.js';
import { AppError } from '../../src/utils/errors.js';
import { dossierJetable, ensureDirs, outputPath, produireFichier, safeUnlink } from '../../src/utils/tmp.js';

beforeAll(ensureDirs);

const petitPdf = async (): Promise<string> => {
  const doc = await PDFDocument.create();
  doc.getForm().createTextField('nom').addToPage(doc.addPage([200, 200]));
  const p = outputPath('petit.pdf');
  await writeFile(p, await doc.save());
  return p;
};

describe('rien ne reste d’un document après un échec', () => {
  it('une sortie commencée est effacée si le travail échoue', async () => {
    let sortie = '';
    await expect(produireFichier('a.pdf', async (out) => {
      sortie = out;
      await writeFile(out, 'début du document');
      throw new AppError('non', 422);
    })).rejects.toMatchObject({ statusCode: 422 });
    expect((await readdir(config.dirs.output)).some((f) => sortie.endsWith(f))).toBe(false);
  });

  it('le dossier d’un processus à part est effacé même si celui-ci est tué en écrivant', async () => {
    let dossier = '';
    await expect(dossierJetable('essai-', async (d) => {
      dossier = d;
      await writeFile(path.join(d, 'pages.zip'), 'pages du document');
      throw new AppError('trop long', 413);
    })).rejects.toMatchObject({ statusCode: 413 });
    expect((await readdir(config.dirs.output)).some((f) => dossier.endsWith(f))).toBe(false);
  });

  it('une réussite ne laisse que le résultat, à sa place habituelle', async () => {
    const p = await petitPdf();
    const zip = await splitAllPdf(p);
    expect(path.dirname(zip)).toBe(config.dirs.output);
    expect((await stat(zip)).size).toBeGreaterThan(0);
    await safeUnlink(p, zip);
  });
});

describe('messages des outils PDF', () => {
  it.each([
    ['numérotation', (p: string) => addBates(p, { prefix: 'Дело' })],
    ['en-tête', (p: string) => addHeaderFooter(p, { header: 'مرحبا' })],
    ['formulaire', (p: string) => fillPdfForm(p, { nom: 'مرحبا' }, false)],
  ])('%s : un alphabet non pris en charge est nommé', async (_nom, outil) => {
    await expect(outil(await petitPdf())).rejects.toMatchObject({ statusCode: 422, message: expect.stringMatching(/latin/i) });
  });

  it('un PDF très abîmé, bavard, reste analysable', async () => {
    const objets = Array.from({ length: 20_000 }, (_, i) => `${i + 10} 0 obj\n<< /A << >\nendobj\n`).join('');
    const p = outputPath('abime.pdf');
    await writeFile(p, `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 0 /Kids [] >>\nendobj\n${objets}trailer\n<< /Root 1 0 R >>\n%%EOF`);
    await expect(refuserSiProtege(p)).resolves.toBeFalsy();
  }, 30_000);
});
