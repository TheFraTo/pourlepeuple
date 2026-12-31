import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

describe('pages légales', () => {
  it.each([
    '/mentions-legales', '/en/legal-notice', '/es/aviso-legal', '/ar/ishaar-qanuni', '/tr/yasal-bildirim',
    '/politique-de-confidentialite',
  ])('%s ne laisse aucun jeton et propose le code source', async (url) => {
    const r = await app.inject({ url });
    expect(r.statusCode).toBe(200);
    expect(r.body).not.toMatch(/\{\{[A-Z]+\}\}/);
    expect(r.body).toContain('https://github.com/TheFraTo/pourlepeuple');
  });
});
