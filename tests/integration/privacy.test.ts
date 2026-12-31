import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { buildApp } from '../../src/app.js';
import { makePng, post } from '../helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

const file = (buf: Buffer, name: string, ct: string) => ({ field: 'file', buffer: buf, filename: name, contentType: ct });

describe('Confidentialité & sécurité', () => {
  it('strip-exif → image valide', async () => {
    const res = await post(app, '/api/confidentialite/strip-exif', [file(await makePng(), 'a.png', 'image/png')]);
    expect(res.statusCode).toBe(200);
    expect((await sharp(res.rawPayload).metadata()).width!).toBeGreaterThan(0);
  });

  it('visionneuse EXIF → JSON structuré', async () => {
    const res = await post(app, '/api/confidentialite/exif', [file(await makePng(), 'a.png', 'image/png')]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    const j = res.json();
    expect(j).toHaveProperty('hasExif');
    expect(Array.isArray(j.fields)).toBe(true);
  });

  it('hash → MD5/SHA (JSON)', async () => {
    const res = await post(app, '/api/confidentialite/hash', [file(Buffer.from('coucou'), 'a.txt', 'text/plain')]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    const j = res.json();
    expect(j.md5).toMatch(/^[0-9a-f]{32}$/);
    expect(j.sha1).toMatch(/^[0-9a-f]{40}$/);
    expect(j.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(j.size).toBe(6);
  });

  it('file-type (PNG) → image/png détecté (JSON)', async () => {
    const res = await post(app, '/api/confidentialite/file-type', [file(await makePng(), 'a.png', 'image/png')]);
    expect(res.statusCode).toBe(200);
    const j = res.json();
    expect(j.detectedMime).toBe('image/png');
    expect(j.mismatch).toBe(false);
  });

  it('file-type (PNG renommé .txt) → incohérence détectée (JSON)', async () => {
    const res = await post(app, '/api/confidentialite/file-type', [file(await makePng(), 'faux.txt', 'application/octet-stream')]);
    expect(res.statusCode).toBe(200);
    const j = res.json();
    expect(j.mismatch).toBe(true);
    expect(j.detectedExt).toBe('png');
    expect(j.claimedExt).toBe('txt');
  });

  it('mot de passe → N mots de passe de longueur L (JSON)', async () => {
    const res = await post(app, '/api/confidentialite/password', [], { length: 16, count: 3 });
    expect(res.statusCode).toBe(200);
    const j = res.json();
    expect(Array.isArray(j.passwords)).toBe(true);
    expect(j.passwords.length).toBe(3);
    expect(j.passwords[0]!.length).toBe(16);
  });

  it('caviardage → image préservée', async () => {
    const res = await post(app, '/api/confidentialite/redact', [file(await makePng(64, 48), 'a.png', 'image/png')], { regions: '[{"x":5,"y":5,"w":20,"h":20}]' });
    expect(res.statusCode).toBe(200);
    expect((await sharp(res.rawPayload).metadata()).width).toBe(64);
  });

  it('caviardage sans zones → 400', async () => {
    const res = await post(app, '/api/confidentialite/redact', [file(await makePng(), 'a.png', 'image/png')]);
    expect(res.statusCode).toBe(400);
  });
});
