import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import { assurerFixtures } from '../fixtures/build-pdf.js';
import { outputPath } from '../../src/utils/tmp.js';
import { MESSAGE_LIBREOFFICE_DELAI } from '../../src/utils/errors.js';

/**
 * Quand LibreOffice est tué par son délai, les DEUX sens de conversion rendent un message qui
 * dit quoi faire, au lieu d'accuser le document.
 *
 * `run` est remplacé par une version qui échoue comme le ferait un vrai délai dépassé :
 * `tests/unit/delai-execfile.test.ts` prouve, avec de vrais processus, que c'est bien la
 * forme que prend l'erreur.
 */
vi.mock('../../src/utils/exec.js', () => ({
  run: vi.fn(async () => {
    throw Object.assign(new Error('Command failed: soffice'), { killed: true, signal: 'SIGTERM', code: null });
  }),
}));

const { officeToPdf } = await import('../../src/services/pdf/office-to-pdf.service.js');
const { pdfToOffice } = await import('../../src/services/pdf/to-office.service.js');

let pdf = '';
beforeAll(async () => { pdf = (await assurerFixtures())['trois-pages.pdf']!; });

describe('LibreOffice qui dépasse son délai', () => {
  it('Office en PDF rend un message qui dit quoi faire', async () => {
    const docx = outputPath('delai.docx');
    await writeFile(docx, 'contenu quelconque : run est remplacé, LibreOffice ne le lira pas');
    await expect(officeToPdf(docx, 'rapport.docx')).rejects.toMatchObject({
      statusCode: 422,
      message: MESSAGE_LIBREOFFICE_DELAI,
    });
  });

  it('PDF en Word aussi', async () => {
    await expect(pdfToOffice(pdf, 'docx')).rejects.toMatchObject({
      statusCode: 422,
      message: MESSAGE_LIBREOFFICE_DELAI,
    });
  });

  it('le statut n’est pas de ceux que le navigateur rejoue', async () => {
    // Rejouer relancerait trois minutes de calcul pour le même résultat. On lit la liste
    // dans le fichier réellement livré, et non une copie qui pourrait diverger.
    const source = await readFile('public/app.js', 'utf8');
    const m = /const REPRISE_STATUTS = new Set\(\[([\d,\s]+)\]\)/.exec(source);
    expect(m, 'REPRISE_STATUTS introuvable dans public/app.js').not.toBeNull();
    const rejoues = m![1]!.split(',').map((s) => Number(s.trim()));
    expect(rejoues.length).toBeGreaterThan(0);
    expect(rejoues).not.toContain(422);
  });
});
