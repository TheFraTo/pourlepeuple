import type { FastifyInstance } from 'fastify';
import pdfRoutes from './pdf.routes.js';
import imageRoutes from './image.routes.js';
import qrRoutes from './qr.routes.js';
import privacyRoutes from './privacy.routes.js';
import docsRoutes from './docs.routes.js';
import audioRoutes from './audio.routes.js';
import pageRoutes from './pages.routes.js';
import adminRoutes from './admin.routes.js';
import { recordDonEvent } from '../services/metrics/metrics.service.js';
import { recordReport } from '../services/reports/reports.service.js';

export default async function registerRoutes(app: FastifyInstance): Promise<void> {
  // Sonde de disponibilité publique : minimale, n'expose aucun interne (uptime/queue → dashboard admin).
  app.get('/api/health', async (_req, reply) => { reply.header('Cache-Control', 'no-store'); return { status: 'ok' }; });

  // Beacon de tracking (clics « don » / « infos » / cœur, remontés par le front).
  // Aucune donnée personnelle ; répond 204. Exclu des stats de requêtes.
  app.post('/api/track', async (req, reply) => {
    const q = (req.query ?? {}) as Record<string, unknown>;
    recordDonEvent(String(q.kind ?? ''), String(q.cause ?? ''));
    return reply.code(204).send();
  });

  // Signalement utilisateur (« Signaler un problème » sur les pages d'outils).
  // Public, borné, sans donnée perso. Anti-CSRF léger (origine) + rate-limit global + plafonds.
  app.post('/api/report', async (req, reply) => {
    const origin = req.headers.origin;
    if (origin && origin !== 'null') {
      try {
        if (new URL(origin).hostname !== (req.headers.host ?? '').split(':')[0]) {
          return reply.code(403).send({ ok: false });
        }
      } catch {
        /* origine non parsable : on n'oppose pas de blocage (plafonds + rate-limit protègent) */
      }
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    // Nettoie les caractères de contrôle ; tronque agressivement.
    const clean = (v: unknown, n: number): string =>
      String(v ?? '')
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
        .trim()
        .slice(0, n);
    const toolId = clean(b.toolId, 80);
    if (!toolId) return reply.code(400).send({ ok: false, error: 'toolId requis' });
    await recordReport({
      toolId,
      toolName: clean(b.toolName, 120) || undefined,
      message: clean(b.message, 2000) || undefined,
      locale: clean(b.locale, 8) || undefined,
      // Un chemin doit etre absolu ET local : '//evil.com/x' est un chemin valide pour
      // un navigateur, mais il pointe vers un autre domaine. Le tableau de bord en fait
      // un lien cliquable — on filtre donc a la source, pas seulement a l'affichage.
      path: (() => { const p = clean(b.path, 200); return /^\/(?!\/)/.test(p) ? p : undefined; })(),
    });
    return reply.code(201).send({ ok: true });
  });

  await app.register(pdfRoutes, { prefix: '/api/pdf' });
  await app.register(imageRoutes, { prefix: '/api/image' });
  await app.register(qrRoutes, { prefix: '/api/qr' });
  await app.register(privacyRoutes, { prefix: '/api/confidentialite' });
  await app.register(docsRoutes, { prefix: '/api/documents' });
  await app.register(audioRoutes, { prefix: '/api/audio' });

  // Dashboard admin : login + tableau de bord temps réel, sous /admin
  await app.register(adminRoutes, { prefix: '/admin' });

  // Pages HTML server-rendered (SEO) : /, /pdf/*, /image/*, sitemap, robots
  await app.register(pageRoutes);
}
