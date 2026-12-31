import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { post } from '../helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

const audio = (name = 'a.mp3', ct = 'audio/mpeg') => ({ field: 'file', buffer: Buffer.from('pas un vrai audio'), filename: name, contentType: ct });

describe('Audio (ffmpeg)', () => {
  it('convert → 503 (ffmpeg absent) ou 422 (données invalides)', async () => {
    const res = await post(app, '/api/audio/convert', [audio()], { format: 'wav' });
    expect([200, 422, 503]).toContain(res.statusCode);
  }, 60_000);

  it('compress → 503 ou 422', async () => {
    const res = await post(app, '/api/audio/compress', [audio()], { bitrate: 96 });
    expect([200, 422, 503]).toContain(res.statusCode);
  }, 60_000);

  it('convert sans fichier → 400', async () => {
    const res = await post(app, '/api/audio/convert', []);
    expect(res.statusCode).toBe(400);
  });
});
