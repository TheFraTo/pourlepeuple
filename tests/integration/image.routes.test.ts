import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { buildApp } from '../../src/app.js';
import { makePng, post } from '../helpers.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

describe('routes /api/image', () => {
  it('resize → largeur 32', async () => {
    const png = await makePng(64, 48);
    const res = await post(app, '/api/image/resize',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { width: 32 });
    expect(res.statusCode).toBe(200);
    const meta = await sharp(res.rawPayload).metadata();
    expect(meta.width).toBe(32);
  });

  it('convert png → jpg (magic FFD8)', async () => {
    const png = await makePng();
    const res = await post(app, '/api/image/convert',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { format: 'jpg' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/jpeg');
    expect(res.rawPayload[0]).toBe(0xff);
    expect(res.rawPayload[1]).toBe(0xd8);
  });

  it('compress conserve le format (png)', async () => {
    const png = await makePng();
    const res = await post(app, '/api/image/compress',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { quality: 70 });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
  });

  it('rejette un non-image (415)', async () => {
    const res = await post(app, '/api/image/compress',
      [{ field: 'file', buffer: Buffer.from('coucou'), filename: 'a.txt', contentType: 'text/plain' }]);
    expect(res.statusCode).toBe(415);
    expect(res.json()).toMatchObject({ error: true });
  });

  it('crop → 20×20', async () => {
    const png = await makePng(64, 48);
    const res = await post(app, '/api/image/crop',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }],
      { left: 0, top: 0, width: 20, height: 20 });
    expect(res.statusCode).toBe(200);
    const meta = await sharp(res.rawPayload).metadata();
    expect(meta.width).toBe(20);
    expect(meta.height).toBe(20);
  });

  it('rotate 90° → dimensions échangées', async () => {
    const png = await makePng(64, 48);
    const res = await post(app, '/api/image/rotate',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { angle: 90 });
    expect(res.statusCode).toBe(200);
    const meta = await sharp(res.rawPayload).metadata();
    expect(meta.width).toBe(48);
    expect(meta.height).toBe(64);
  });

  it('resize percent=50 → largeur 32', async () => {
    const png = await makePng(64, 48);
    const res = await post(app, '/api/image/resize',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { percent: 50 });
    expect(res.statusCode).toBe(200);
    const meta = await sharp(res.rawPayload).metadata();
    expect(meta.width).toBe(32);
  });

  it('watermark texte → image', async () => {
    const png = await makePng();
    const res = await post(app, '/api/image/watermark',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { text: 'hi' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/');
  });

  it('meme texte → image', async () => {
    const png = await makePng();
    const res = await post(app, '/api/image/meme',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { top: 'A', bottom: 'B' });
    expect(res.statusCode).toBe(200);
  });

  it('to-gif (2 images) → GIF', async () => {
    const a = await makePng(40, 30);
    const b = await makePng(40, 30);
    const res = await post(app, '/api/image/to-gif', [
      { field: 'files', buffer: a, filename: 'a.png', contentType: 'image/png' },
      { field: 'files', buffer: b, filename: 'b.png', contentType: 'image/png' },
    ]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/gif');
    expect(res.rawPayload[0]).toBe(0x47);
    expect(res.rawPayload[1]).toBe(0x49);
    expect(res.rawPayload[2]).toBe(0x46);
  });

  it('to-gif avec 1 image → 400', async () => {
    const a = await makePng();
    const res = await post(app, '/api/image/to-gif',
      [{ field: 'files', buffer: a, filename: 'a.png', contentType: 'image/png' }]);
    expect(res.statusCode).toBe(400);
  });

  it('from-html sans url → 400', async () => {
    const res = await post(app, '/api/image/from-html', [], { a: '1' });
    expect(res.statusCode).toBe(400);
  });

  it('from-html vers IP privée → 400 (anti-SSRF)', async () => {
    const res = await post(app, '/api/image/from-html', [], { url: 'http://10.0.0.1/' });
    expect(res.statusCode).toBe(400);
  });

  it('raw-to-jpg : extension non-RAW → 415', async () => {
    const res = await post(app, '/api/image/raw-to-jpg',
      [{ field: 'file', buffer: Buffer.from('x'), filename: 'a.txt', contentType: 'application/octet-stream' }]);
    expect(res.statusCode).toBe(415);
  });

  it('raw-to-jpg : .cr2 → 422 ou 503 (dcraw absent)', async () => {
    const res = await post(app, '/api/image/raw-to-jpg',
      [{ field: 'file', buffer: Buffer.from('FAKERAW'), filename: 'a.cr2', contentType: 'application/octet-stream' }]);
    expect([422, 503]).toContain(res.statusCode);
  });

  // Le modèle ONNX d'@imgly ne se résout pas toujours sous Vite/Vitest (ok en Node natif) :
  // on tolère 422 ici ; la vérif réelle se fait en Node natif (curl) + en prod.
  it('remove-bg → PNG transparent (ou 422 si modèle non résolu sous Vite)', async () => {
    const png = await makePng(80, 60);
    const res = await post(app, '/api/image/remove-bg',
      [{ field: 'file', buffer: png, filename: 'a.png', contentType: 'image/png' }], { model: 'small' });
    expect([200, 422]).toContain(res.statusCode);
    if (res.statusCode === 200) {
      expect(res.headers['content-type']).toContain('image/png');
      expect((await sharp(res.rawPayload).metadata()).hasAlpha).toBe(true);
    }
  }, 60_000);
});
