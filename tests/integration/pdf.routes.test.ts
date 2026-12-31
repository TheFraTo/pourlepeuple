import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';
import { buildApp } from '../../src/app.js';
import { makePdf, makePdfForm, makePng, post } from '../helpers.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

describe('routes /api/pdf', () => {
  it('merge 2 PDF (1 + 2 pages) → 3 pages', async () => {
    const a = await makePdf(1);
    const b = await makePdf(2);
    const res = await post(app, '/api/pdf/merge', [
      { field: 'files', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' },
      { field: 'files', buffer: b, filename: 'b.pdf', contentType: 'application/pdf' },
    ]);
    expect(res.statusCode).toBe(200);
    const out = await PDFDocument.load(res.rawPayload);
    expect(out.getPageCount()).toBe(3);
  });

  it('merge avec 1 seul fichier → 400', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/merge',
      [{ field: 'files', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(400);
  });

  it('split "1-2,4" sur 5 pages → 3 pages', async () => {
    const a = await makePdf(5);
    const res = await post(app, '/api/pdf/split',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { ranges: '1-2,4' });
    expect(res.statusCode).toBe(200);
    const out = await PDFDocument.load(res.rawPayload);
    expect(out.getPageCount()).toBe(3);
  });

  it('split sans "ranges" → 400', async () => {
    const a = await makePdf(3);
    const res = await post(app, '/api/pdf/split',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(400);
  });

  it('compress avec profil invalide → 400', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/compress',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { profile: 'bidon' });
    expect(res.statusCode).toBe(400);
  });

  it('404 → enveloppe JSON cohérente', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: true, statusCode: 404 });
  });

  it('rotate 90° → PDF valide, pages inchangées', async () => {
    const a = await makePdf(3);
    const res = await post(app, '/api/pdf/rotate',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { angle: 90 });
    expect(res.statusCode).toBe(200);
    expect((await PDFDocument.load(res.rawPayload)).getPageCount()).toBe(3);
  });

  it('organize "3,1" → 2 pages', async () => {
    const a = await makePdf(3);
    const res = await post(app, '/api/pdf/organize',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { order: '3,1' });
    expect(res.statusCode).toBe(200);
    expect((await PDFDocument.load(res.rawPayload)).getPageCount()).toBe(2);
  });

  it('from-images (PNG) → PDF 1 page', async () => {
    const png = await makePng();
    const res = await post(app, '/api/pdf/from-images',
      [{ field: 'files', buffer: png, filename: 'a.png', contentType: 'image/png' }]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((await PDFDocument.load(res.rawPayload)).getPageCount()).toBe(1);
  });

  it('split-all → ZIP (magic PK)', async () => {
    const a = await makePdf(2);
    const res = await post(app, '/api/pdf/split-all',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/zip');
    expect(res.rawPayload[0]).toBe(0x50);
    expect(res.rawPayload[1]).toBe(0x4b);
  });

  it('page-numbers → PDF valide', async () => {
    const a = await makePdf(2);
    const res = await post(app, '/api/pdf/page-numbers',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { format: '{n}/{total}' });
    expect(res.statusCode).toBe(200);
    expect((await PDFDocument.load(res.rawPayload)).getPageCount()).toBe(2);
  });

  it('watermark sans texte → 400', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/watermark',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(400);
  });

  // Délai explicite comme les autres tests Ghostscript de ce fichier : ce test lance un binaire
  // externe et devenait instable quand la suite tourne en parallèle sur une machine chargée.
  it('to-images → ZIP (ou 503 si Ghostscript absent)', async () => {
    const a = await makePdf(2);
    const res = await post(app, '/api/pdf/to-images',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { dpi: 72 });
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) {
      expect(res.headers['content-type']).toContain('application/zip');
      expect(res.rawPayload[0]).toBe(0x50);
      expect(res.rawPayload[1]).toBe(0x4b);
    }
  }, 60_000);

  it('pdfa → PDF (ou 503 si Ghostscript absent)', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/pdfa',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) expect(res.headers['content-type']).toContain('application/pdf');
  });

  it('repair → PDF (ou 503 si Ghostscript absent)', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/repair',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) {
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.rawPayload[0]).toBe(0x25);
    }
  });

  it('protect sans mot de passe → 400', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/protect',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(400);
  });

  it('protect avec mot de passe → PDF (ou 503 si qpdf absent)', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/protect',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { password: 'secret123' });
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) {
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.rawPayload[0]).toBe(0x25);
    }
  });

  it('unlock un PDF non protégé → 200 (ou 503 si qpdf absent)', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/unlock',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect([200, 503]).toContain(res.statusCode);
  });

  it('from-office : format non supporté → 415', async () => {
    const res = await post(app, '/api/pdf/from-office',
      [{ field: 'file', buffer: Buffer.from('x'), filename: 'a.png', contentType: 'image/png' }]);
    expect(res.statusCode).toBe(415);
  });

  it('from-office : .txt → PDF (ou 503 si LibreOffice absent)', async () => {
    const res = await post(app, '/api/pdf/from-office',
      [{ field: 'file', buffer: Buffer.from('Bonjour le peuple'), filename: 'a.txt', contentType: 'text/plain' }]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) {
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.rawPayload[0]).toBe(0x25);
    }
  }, 90_000);

  it('ocr : langue invalide → 400', async () => {
    const png = await makePng();
    const res = await post(app, '/api/pdf/ocr',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { lang: '123' });
    expect(res.statusCode).toBe(400);
  });

  it('ocr : image → PDF (ou 503 si Tesseract absent)', async () => {
    const png = await makePng();
    const res = await post(app, '/api/pdf/ocr',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { lang: 'eng' });
    expect([200, 503]).toContain(res.statusCode);
  }, 60_000);

  it('compare avec 1 seul PDF → 400', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/compare',
      [{ field: 'files', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(400);
  });

  it('compare 2 PDF → PDF (ou 503 si Ghostscript absent)', async () => {
    const a = await makePdf(1);
    const b = await makePdf(1);
    const res = await post(app, '/api/pdf/compare', [
      { field: 'files', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' },
      { field: 'files', buffer: b, filename: 'b.pdf', contentType: 'application/pdf' },
    ]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode === 200) expect(res.headers['content-type']).toContain('application/pdf');
  }, 60_000);

  it('to-office (PDF→docx) → fichier (ou 503 si LibreOffice absent)', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/to-office',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { format: 'docx' });
    expect([200, 503]).toContain(res.statusCode);
  }, 90_000);

  it('from-html sans url → 400', async () => {
    const res = await post(app, '/api/pdf/from-html', [], { a: '1' });
    expect(res.statusCode).toBe(400);
  });

  it('from-html vers localhost → 400 (anti-SSRF)', async () => {
    const res = await post(app, '/api/pdf/from-html', [], { url: 'http://localhost:80/' });
    expect(res.statusCode).toBe(400);
  });

  it('from-html vers IP métadonnées cloud → 400 (anti-SSRF)', async () => {
    const res = await post(app, '/api/pdf/from-html', [], { url: 'http://169.254.169.254/latest/meta-data/' });
    expect(res.statusCode).toBe(400);
  });

  it('fill-form remplit un champ texte', async () => {
    const f = await makePdfForm('nom');
    const res = await post(app, '/api/pdf/fill-form',
      [{ field: 'file', buffer: f, filename: 'f.pdf', contentType: 'application/pdf' }],
      { fields: JSON.stringify({ nom: 'Dupont' }) });
    expect(res.statusCode).toBe(200);
    const out = await PDFDocument.load(res.rawPayload);
    expect(out.getForm().getTextField('nom').getText()).toBe('Dupont');
  });

  it('fill-form JSON invalide → 400', async () => {
    const f = await makePdfForm();
    const res = await post(app, '/api/pdf/fill-form',
      [{ field: 'file', buffer: f, filename: 'f.pdf', contentType: 'application/pdf' }], { fields: 'pas-du-json' });
    expect(res.statusCode).toBe(400);
  });

  it('fill-form sur un PDF sans formulaire → 422', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/fill-form',
      [{ field: 'file', buffer: a, filename: 'a.pdf', contentType: 'application/pdf' }], { fields: '{"x":"y"}' });
    expect(res.statusCode).toBe(422);
  });

  it('sign appose une signature (PDF + image) → 200', async () => {
    const a = await makePdf(1);
    const png = await makePng(80, 40);
    const res = await post(app, '/api/pdf/sign', [
      { field: 'files', buffer: a, filename: 'doc.pdf', contentType: 'application/pdf' },
      { field: 'files', buffer: png, filename: 'sig.png', contentType: 'image/png' },
    ], { position: 'bottom-right', date: '1' });
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload[0]).toBe(0x25);
    expect((await PDFDocument.load(res.rawPayload)).getPageCount()).toBe(1);
  });

  it('sign avec 1 seul fichier → 400', async () => {
    const a = await makePdf(1);
    const res = await post(app, '/api/pdf/sign',
      [{ field: 'files', buffer: a, filename: 'doc.pdf', contentType: 'application/pdf' }]);
    expect(res.statusCode).toBe(400);
  });
});
