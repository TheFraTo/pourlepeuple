import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { buildApp } from '../../src/app.js';
import { makePng, post } from '../helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

const img = async (field = 'file') => ({ field, buffer: await makePng(64, 48), filename: 'a.png', contentType: 'image/png' });

async function expectImage(res: { statusCode: number; rawPayload: Buffer }) {
  expect(res.statusCode).toBe(200);
  const meta = await sharp(res.rawPayload).metadata();
  expect(meta.width).toBeGreaterThan(0);
}

describe('Image (filtres)', () => {
  it('grayscale', async () => expectImage(await post(app, '/api/image/grayscale', [await img()])));
  it('sepia', async () => expectImage(await post(app, '/api/image/sepia', [await img()])));
  it('invert', async () => expectImage(await post(app, '/api/image/invert', [await img()])));
  it('normalize', async () => expectImage(await post(app, '/api/image/normalize', [await img()])));
  it('threshold', async () => expectImage(await post(app, '/api/image/threshold', [await img()], { threshold: 120 })));
  it('tint', async () => expectImage(await post(app, '/api/image/tint', [await img()], { color: '#3366cc' })));
  it('adjust', async () => expectImage(await post(app, '/api/image/adjust', [await img()], { brightness: 1.2, contrast: 1.1, saturation: 0.8, gamma: 1.5 })));
  it('rejette un non-image (415)', async () => {
    const res = await post(app, '/api/image/grayscale', [{ field: 'file', buffer: Buffer.from('x'), filename: 'a.txt', contentType: 'text/plain' }]);
    expect(res.statusCode).toBe(415);
  });
});

describe('Image lots B/C/D', () => {
  it('blur', async () => expectImage(await post(app, '/api/image/blur', [await img()], { sigma: 5 })));
  it('sharpen', async () => expectImage(await post(app, '/api/image/sharpen', [await img()], { sigma: 2 })));
  it('median', async () => expectImage(await post(app, '/api/image/median', [await img()], { size: 3 })));
  it('pixelate', async () => expectImage(await post(app, '/api/image/pixelate', [await img()], { blocks: 16 })));
  it('blur-region', async () => expectImage(await post(app, '/api/image/blur-region', [await img()], { x: 5, y: 5, w: 20, h: 20, sigma: 8 })));
  it('mirror horizontal', async () => expectImage(await post(app, '/api/image/mirror', [await img()], { dir: 'horizontal' })));
  it('mirror vertical', async () => expectImage(await post(app, '/api/image/mirror', [await img()], { dir: 'vertical' })));
  it('border couleur', async () => {
    const res = await post(app, '/api/image/border', [await img()], { width: 10, color: '#ff0000' });
    expect(res.statusCode).toBe(200);
    expect((await sharp(res.rawPayload).metadata()).width).toBe(64 + 20);
  });
  it('border transparent → png', async () => expectImage(await post(app, '/api/image/border', [await img()], { width: 8, color: 'transparent' })));
  it('rounded → png alpha', async () => {
    const res = await post(app, '/api/image/rounded', [await img()], { radius: 8 });
    expect(res.statusCode).toBe(200);
    expect((await sharp(res.rawPayload).metadata()).hasAlpha).toBe(true);
  });
  it('trim (image bordée)', async () => {
    const bordered = await sharp({ create: { width: 60, height: 60, channels: 3, background: '#ffffff' } })
      .composite([{ input: { create: { width: 30, height: 30, channels: 3, background: { r: 200, g: 30, b: 30 } } }, left: 15, top: 15 }])
      .png().toBuffer();
    const res = await post(app, '/api/image/trim', [{ field: 'file', buffer: bordered, filename: 'b.png', contentType: 'image/png' }]);
    expect(res.statusCode).toBe(200);
    expect((await sharp(res.rawPayload).metadata()).width!).toBeLessThan(60);
  });
  it('flatten-transparency', async () => expectImage(await post(app, '/api/image/flatten-transparency', [await img()], { color: '#ffffff' })));
  it('extract-channel rouge', async () => expectImage(await post(app, '/api/image/extract-channel', [await img()], { channel: 'red' })));
  it('extract-channel alpha', async () => expectImage(await post(app, '/api/image/extract-channel', [await img()], { channel: 'alpha' })));
  it('replace-color → couleur', async () => expectImage(await post(app, '/api/image/replace-color', [await img()], { from: '#ffffff', to: '#000000', tolerance: 80 })));
  it('replace-color → transparent', async () => expectImage(await post(app, '/api/image/replace-color', [await img()], { from: '#000000', tolerance: 80, transparent: '1' })));
});

function isZip(buf: Buffer): boolean {
  return buf[0] === 0x50 && buf[1] === 0x4b;
}

describe('Image lots E/F/G (dérivés, montage, analyse)', () => {
  it('favicon → ZIP', async () => {
    const res = await post(app, '/api/image/favicon', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(isZip(res.rawPayload)).toBe(true);
  });
  it('app-icons → ZIP', async () => {
    const res = await post(app, '/api/image/app-icons', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(isZip(res.rawPayload)).toBe(true);
  });
  it('social-crops → ZIP', async () => {
    const res = await post(app, '/api/image/social-crops', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(isZip(res.rawPayload)).toBe(true);
  });
  it('contact-sheet (2 images) → PNG', async () => {
    const res = await post(app, '/api/image/contact-sheet', [await img('files'), await img('files')], { cols: 2 });
    expect(res.statusCode).toBe(200);
    expect((await sharp(res.rawPayload).metadata()).format).toBe('png');
  });
  it('sprite (2 images) → ZIP', async () => {
    const res = await post(app, '/api/image/sprite', [await img('files'), await img('files')], { size: 48 });
    expect(res.statusCode).toBe(200);
    expect(isZip(res.rawPayload)).toBe(true);
  });
  it('palette → JSON (couleurs hex)', async () => {
    const res = await post(app, '/api/image/palette', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    const j = res.json();
    expect(Array.isArray(j.colors)).toBe(true);
    expect(j.colors[0].hex).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('histogram → JSON (data-URI PNG)', async () => {
    const res = await post(app, '/api/image/histogram', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.json().dataUri).toMatch(/^data:image\/png;base64,/);
  });
  it('base64 → JSON (data-URI)', async () => {
    const res = await post(app, '/api/image/base64', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.json().dataUri).toContain('data:image');
  });
  it('optimize → image', async () => expectImage(await post(app, '/api/image/optimize', [await img()])));
  it('daltonism → image', async () => expectImage(await post(app, '/api/image/daltonism', [await img()], { type: 'protanopia' })));
  it('lqip → data-URI', async () => {
    const res = await post(app, '/api/image/lqip', [await img()]);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('data:image/jpeg');
  });
});
