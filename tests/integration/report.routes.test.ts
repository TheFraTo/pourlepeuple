import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { reportsSnapshot } from '../../src/services/reports/reports.service.js';

describe('POST /api/report — signalements utilisateurs', () => {
  let app: FastifyInstance;
  beforeAll(async () => { app = await buildApp(); });
  afterAll(async () => { await app.close(); });

  it('enregistre un signalement valide (201) et l’expose dans le snapshot', async () => {
    const before = reportsSnapshot().total;
    const res = await app.inject({
      method: 'POST',
      url: '/api/report',
      payload: { toolId: 'pdf-merge', toolName: 'Fusionner PDF', message: 'Test vitest — bug', locale: 'fr', path: '/pdf/fusionner-pdf' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ ok: true });
    const snap = reportsSnapshot();
    expect(snap.total).toBe(before + 1);
    expect(snap.recent[0]).toMatchObject({ toolId: 'pdf-merge', toolName: 'Fusionner PDF', message: 'Test vitest — bug' });
  });

  it('accepte un signalement sans détail (message facultatif)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/report', payload: { toolId: 'qr-make' } });
    expect(res.statusCode).toBe(201);
    expect(reportsSnapshot().recent[0]).toMatchObject({ toolId: 'qr-make' });
  });

  it('rejette sans toolId (400)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/report', payload: { message: 'sans outil' } });
    expect(res.statusCode).toBe(400);
  });

  it('tronque message (≤2000) et toolId (≤80)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/report', payload: { toolId: 'x'.repeat(200), message: 'y'.repeat(5000) } });
    expect(res.statusCode).toBe(201);
    const top = reportsSnapshot().recent[0];
    expect(top.toolId.length).toBe(80);
    expect((top.message ?? '').length).toBe(2000);
  });

  it('le snapshot admin reste protégé sans session (≥400)', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin/api/snapshot' });
    // 401 (session) / 403 (géo) / 503 (non configuré) selon l'env — jamais 200.
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
  });

  it('écarte un chemin qui ne mène pas vers ce site', async () => {
    // « //evil.example/x » est un chemin recevable pour un navigateur, mais il est
    // relatif au PROTOCOLE : il mène vers un autre domaine. Le tableau de bord en fait
    // un lien cliquable, on filtre donc à la source. Le signalement reste accepté —
    // seul le chemin est écarté, pour ne pas perdre le retour de l'utilisateur.
    const res = await app.inject({
      method: 'POST',
      url: '/api/report',
      payload: { toolId: 'pdf-merge', path: '//evil.example/hamecon' },
    });
    expect(res.statusCode).toBe(201);
    expect(reportsSnapshot().recent[0].path).toBeUndefined();
  });

  it('écarte aussi un chemin qui n’est pas absolu', async () => {
    for (const mauvais of ['javascript:alert(1)', 'https://evil.example', 'sans-slash']) {
      const res = await app.inject({
        method: 'POST', url: '/api/report', payload: { toolId: 'pdf-merge', path: mauvais },
      });
      expect(res.statusCode).toBe(201);
      expect(reportsSnapshot().recent[0].path).toBeUndefined();
    }
  });

  it('conserve un chemin local normal', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/report',
      payload: { toolId: 'pdf-merge', path: '/pdf/fusionner' },
    });
    expect(res.statusCode).toBe(201);
    expect(reportsSnapshot().recent[0].path).toBe('/pdf/fusionner');
  });
});
