import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';
import { buildApp } from '../../src/app.js';
import { post } from '../helpers.js';

async function makePdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) {
    const p = doc.addPage([200, 200]);
    p.drawText(String(i + 1), { x: 20, y: 100, size: 24 });
  }
  return Buffer.from(await doc.save());
}
async function pageCount(buf: Uint8Array): Promise<number> {
  return (await PDFDocument.load(buf)).getPageCount();
}
const pdfFile = (buf: Buffer, field = 'file') => ({ field, buffer: buf, filename: 'a.pdf', contentType: 'application/pdf' });

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

describe('PDF', () => {
  it('reverse → même nb de pages', async () => {
    const res = await post(app, '/api/pdf/reverse', [pdfFile(await makePdf(3))]);
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(3);
  });

  it('even-odd (impaires) → 2 pages sur 3', async () => {
    const res = await post(app, '/api/pdf/even-odd', [pdfFile(await makePdf(3))], { which: 'odd' });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(2);
  });

  it('even-odd (paires) → 2 pages sur 4', async () => {
    const res = await post(app, '/api/pdf/even-odd', [pdfFile(await makePdf(4))], { which: 'even' });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(2);
  });

  it('duplicate ×2 → 6 pages', async () => {
    const res = await post(app, '/api/pdf/duplicate', [pdfFile(await makePdf(3))], { times: 2 });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(6);
  });

  it('add-blank → 4 pages', async () => {
    const res = await post(app, '/api/pdf/add-blank', [pdfFile(await makePdf(3))], { position: 2 });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(4);
  });

  it('insert (3 + 2 après page 1) → 5 pages', async () => {
    const res = await post(app, '/api/pdf/insert', [pdfFile(await makePdf(3), 'files'), pdfFile(await makePdf(2), 'files')], { afterPage: 1 });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(5);
  });

  it('strip-metadata → 200, pages préservées', async () => {
    const res = await post(app, '/api/pdf/strip-metadata', [pdfFile(await makePdf(3))]);
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(3);
  });

  it('flatten → 200', async () => {
    const res = await post(app, '/api/pdf/flatten', [pdfFile(await makePdf(2))]);
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(2);
  });
});

describe('PDF (imposition + tampons)', () => {
  it('n-up 2/feuille : 4 pages → 2 feuilles', async () => {
    const res = await post(app, '/api/pdf/n-up', [pdfFile(await makePdf(4))], { n: 2 });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(2);
  });

  it('booklet : 3 pages → complété à 4 → 2 feuilles', async () => {
    const res = await post(app, '/api/pdf/booklet', [pdfFile(await makePdf(3))]);
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(2);
  });

  it('header-footer → 200, pages préservées', async () => {
    const res = await post(app, '/api/pdf/header-footer', [pdfFile(await makePdf(3))], { header: 'Confidentiel', footer: 'pourlepeuple.fr' });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(3);
  });

  it('header-footer sans texte → 400', async () => {
    const res = await post(app, '/api/pdf/header-footer', [pdfFile(await makePdf(2))]);
    expect(res.statusCode).toBe(400);
  });

  it('bates → 200', async () => {
    const res = await post(app, '/api/pdf/bates', [pdfFile(await makePdf(3))], { prefix: 'ABC-', start: 1, digits: 6 });
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(3);
  });
});

describe('PDF (texte + pièce jointe)', () => {
  it('extract-text → .txt (ou 503 si gs absent)', async () => {
    const res = await post(app, '/api/pdf/extract-text', [pdfFile(await makePdf(2))]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) expect(res.headers['content-type']).toContain('text/plain');
  }, 60_000);

  it('to-markdown → .md (ou 503 si gs absent)', async () => {
    const res = await post(app, '/api/pdf/to-markdown', [pdfFile(await makePdf(2))]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) expect(res.headers['content-type']).toContain('text/markdown');
  }, 60_000);

  it('attach (PDF + fichier) → PDF valide', async () => {
    const res = await post(app, '/api/pdf/attach', [
      pdfFile(await makePdf(2), 'files'),
      { field: 'files', buffer: Buffer.from('coucou pièce jointe'), filename: 'note.txt', contentType: 'text/plain' },
    ]);
    expect(res.statusCode).toBe(200);
    expect(await pageCount(res.rawPayload)).toBe(2);
  });

  it('attach avec 1 seul fichier → 400', async () => {
    const res = await post(app, '/api/pdf/attach', [pdfFile(await makePdf(1), 'files')]);
    expect(res.statusCode).toBe(400);
  });
});
