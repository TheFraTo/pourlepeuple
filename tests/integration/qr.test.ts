import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import QRCode from 'qrcode';
import { buildApp } from '../../src/app.js';
import { post } from '../helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

describe('QR & codes-barres', () => {
  it('génère un QR code (PNG)', async () => {
    const res = await post(app, '/api/qr/generate', [], { text: 'https://pourlepeuple.fr' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    expect(res.rawPayload[0]).toBe(0x89);
  });

  it('génère un code-barres (PNG)', async () => {
    const res = await post(app, '/api/qr/barcode', [], { text: 'PLP-2026', type: 'code128' });
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload[0]).toBe(0x89);
  });

  it('lit un QR code (round-trip, JSON)', async () => {
    const qr = await QRCode.toBuffer('CONTENU-TEST-123', { width: 300, margin: 3 });
    const res = await post(app, '/api/qr/read', [{ field: 'file', buffer: qr, filename: 'qr.png', contentType: 'image/png' }]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.json().content).toBe('CONTENU-TEST-123');
  });

  it('QR sans contenu → 400', async () => {
    const res = await post(app, '/api/qr/generate', []);
    expect(res.statusCode).toBe(400);
  });

  it('code-barres EAN-13 invalide → 422', async () => {
    const res = await post(app, '/api/qr/barcode', [], { text: 'pas-un-ean', type: 'ean13' });
    expect(res.statusCode).toBe(422);
  });
});
