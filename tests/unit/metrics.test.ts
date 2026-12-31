import { describe, it, expect } from 'vitest';
import { recordHttp, metricsSnapshot } from '../../src/services/metrics/metrics.service.js';

type Snap = {
  totals: { requests: number; treatments: number; treatmentsOk: number; humanRequests: number; botRequests: number };
  byTool: Array<{ tool: string; ok: number; u: number; s: number; q: number; r: number;
    ko?: number; echecs: number }>;
  today: { requests: number; treatments: number; visitors: number; humans: number };
  sources: Record<string, number>;
  devices: Record<string, number>;
  humans: { total: number; bots: number };
  queue: unknown;
};

// UA navigateur réaliste (non-bot) par défaut pour les tests « humains ».
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IPAD_UA =
  'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/604.1';

describe('métriques (X3)', () => {
  it('compte requêtes/traitements, exclut /api/health, agrège par outil', () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'POST', route: '/api/image/resize', status: 200, ms: 12, ip: '1.2.3.4' });
    recordHttp({ method: 'POST', route: '/api/image/resize', status: 422, ms: 8, ip: '1.2.3.4' });
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 3, ip: '5.6.7.8' });
    recordHttp({ method: 'GET', route: '/api/health', status: 200, ms: 1, ip: '9.9.9.9' }); // exclu
    recordHttp({ method: 'GET', route: '/admin', status: 200, ms: 1, ip: '9.9.9.9' }); // exclu
    const after = metricsSnapshot() as unknown as Snap;

    expect(after.totals.requests).toBe(before.totals.requests + 3); // health + admin exclus
    expect(after.totals.treatments).toBe(before.totals.treatments + 2);
    expect(after.totals.treatmentsOk).toBe(before.totals.treatmentsOk + 1);
    const resize = after.byTool.find((t) => t.tool === 'image:resize');
    expect(resize).toBeTruthy();
    expect(resize!.ok).toBeGreaterThanOrEqual(1);
    // 422 est une erreur de l'UTILISATEUR (fichier invalide), pas un défaut de notre côté.
    expect(resize!.u).toBeGreaterThanOrEqual(1);
  });

  it('classe les échecs par nature — quatre issues, quatre décisions', () => {
    const outil = '/api/pdf/taxonomie-test';
    const cle = 'pdf:taxonomie-test';
    const avant = (metricsSnapshot() as unknown as Snap).byTool.find((t) => t.tool === cle);
    const base = avant ?? { ok: 0, u: 0, s: 0, q: 0, r: 0, echecs: 0 };

    // Un cas de chaque, plus deux réussites.
    for (const status of [200, 201, 422, 500, 503, 429]) {
      recordHttp({ method: 'POST', route: outil, status, ms: 5, ip: '203.0.113.55' });
    }

    const t = (metricsSnapshot() as unknown as Snap).byTool.find((x) => x.tool === cle);
    expect(t).toBeTruthy();
    expect(t!.ok - base.ok).toBe(2);          // 200 et 201
    expect(t!.u - base.u).toBe(1);            // 422 : l'utilisateur s'est trompé
    expect(t!.s - base.s).toBe(1);            // 500 : c'est nous
    expect(t!.q - base.q).toBe(1);            // 503 : file saturée
    expect(t!.r - base.r).toBe(1);            // 429 : anti-abus

    // Le point de tout l'exercice : sans la taxonomie, ces quatre lignes ne formaient
    // qu'un « 4 échecs » qui ne disait pas s'il fallait corriger, ajouter de la capacité,
    // assouplir un plafond, ou ne rien faire du tout.
    expect(t!.echecs - base.echecs).toBe(4);
  });

  it('snapshot expose les blocs attendus', () => {
    const s = metricsSnapshot();
    expect(s).toHaveProperty('totals');
    expect(s).toHaveProperty('today');
    expect(s).toHaveProperty('last7days');
    expect(s).toHaveProperty('queue');
    expect(s).toHaveProperty('system');
    expect(s).toHaveProperty('sources');
    expect(s).toHaveProperty('devices');
    expect(s).toHaveProperty('humans');
    expect(s).toHaveProperty(['today', 'humans']);
    expect(Array.isArray((s as { last7days: unknown[] }).last7days)).toBe(true);
  });

  it("exclut l'IP opérateur (192.0.2.10) de TOUS les compteurs", () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '192.0.2.10', ua: DESKTOP_UA });
    recordHttp({ method: 'POST', route: '/api/image/resize', status: 200, ms: 5, ip: '192.0.2.10', ua: DESKTOP_UA });
    const after = metricsSnapshot() as unknown as Snap;
    expect(after.totals.requests).toBe(before.totals.requests);
    expect(after.totals.treatments).toBe(before.totals.treatments);
    expect(after.totals.humanRequests).toBe(before.totals.humanRequests);
    expect(after.today.requests).toBe(before.today.requests);
  });

  it('compte un bot comme bot (jamais humain) sans incrémenter sources/devices', () => {
    const before = metricsSnapshot() as unknown as Snap;
    const botUa = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '203.0.113.7', ua: botUa, referer: 'https://www.google.com/' });
    const after = metricsSnapshot() as unknown as Snap;
    expect(after.totals.botRequests).toBe(before.totals.botRequests + 1);
    expect(after.totals.humanRequests).toBe(before.totals.humanRequests);
    expect(after.humans.bots).toBe(before.humans.bots + 1);
    // Aucune source/device incrémentée par un bot.
    const srcDelta = (after.sources.search ?? 0) - (before.sources.search ?? 0);
    const devDelta = (after.devices.desktop ?? 0) - (before.devices.desktop ?? 0);
    expect(srcDelta).toBe(0);
    expect(devDelta).toBe(0);
  });

  it('classe le référent Google en source « search »', () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.1', ua: DESKTOP_UA, referer: 'https://www.google.com/' });
    const after = metricsSnapshot() as unknown as Snap;
    expect((after.sources.search ?? 0)).toBe((before.sources.search ?? 0) + 1);
  });

  it('classe un référent du propre hôte en source « internal »', () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'GET', route: '/image/compresser', status: 200, ms: 2, ip: '198.51.100.2', ua: DESKTOP_UA, referer: 'https://pourlepeuple.fr/pdf/fusionner' });
    const after = metricsSnapshot() as unknown as Snap;
    expect((after.sources.internal ?? 0)).toBe((before.sources.internal ?? 0) + 1);
  });

  it('classe un référent vide en source « direct »', () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'GET', route: '/qr', status: 200, ms: 2, ip: '198.51.100.3', ua: DESKTOP_UA, referer: '' });
    const after = metricsSnapshot() as unknown as Snap;
    expect((after.sources.direct ?? 0)).toBe((before.sources.direct ?? 0) + 1);
  });

  it('classe les appareils : iPhone → mobile, iPad → tablet, desktop → desktop', () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.4', ua: IPHONE_UA });
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.5', ua: IPAD_UA });
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.6', ua: DESKTOP_UA });
    const after = metricsSnapshot() as unknown as Snap;
    expect((after.devices.mobile ?? 0)).toBe((before.devices.mobile ?? 0) + 1);
    expect((after.devices.tablet ?? 0)).toBe((before.devices.tablet ?? 0) + 1);
    expect((after.devices.desktop ?? 0)).toBe((before.devices.desktop ?? 0) + 1);
  });

  it('compte les humains uniques (jour) séparément des visiteurs', () => {
    const before = metricsSnapshot() as unknown as Snap;
    recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.77', ua: DESKTOP_UA });
    const after = metricsSnapshot() as unknown as Snap;
    expect(after.today.humans).toBeGreaterThanOrEqual(before.today.humans + 1);
  });

  it('tolère ua/referer absents (sans referer → direct, sans ua → bot)', () => {
    const before = metricsSnapshot() as unknown as Snap;
    // ua absent ⇒ isBot=true ⇒ compté en bot, pas de source/device.
    expect(() => recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.40' })).not.toThrow();
    const mid = metricsSnapshot() as unknown as Snap;
    expect(mid.totals.botRequests).toBe(before.totals.botRequests + 1);
    // ua présent mais referer absent ⇒ humain, source direct.
    expect(() => recordHttp({ method: 'GET', route: '/pdf/fusionner', status: 200, ms: 2, ip: '198.51.100.41', ua: DESKTOP_UA })).not.toThrow();
    const after = metricsSnapshot() as unknown as Snap;
    expect((after.sources.direct ?? 0)).toBe((mid.sources.direct ?? 0) + 1);
  });
});

describe('série quotidienne du tableau de bord', () => {
  it('expose 30 jours consécutifs, chacun avec son compte d’humains', () => {
    const snap = metricsSnapshot() as unknown as {
      last7days: Array<{ date: string; requests: number; treatments: number; visitors: number; humans: number }>;
    };
    // Le champ garde son ancien nom — le front l'utilise — mais porte bien 30 jours.
    expect(snap.last7days).toHaveLength(30);

    const dates = snap.last7days.map((j) => j.date);
    expect(new Set(dates).size).toBe(30); // aucun doublon
    expect([...dates].sort()).toEqual(dates); // du plus ancien au plus récent

    for (const j of snap.last7days) {
      // `humans` était collecté et persisté depuis juin, mais n'était pas mis dans
      // l'objet envoyé au front : la courbe des vraies personnes existait déjà, et
      // personne ne l'avait jamais vue. Ce test empêche qu'elle disparaisse à nouveau.
      expect(typeof j.humans).toBe('number');
      expect(j.humans).toBeGreaterThanOrEqual(0);
      expect(j.humans).toBeLessThanOrEqual(j.visitors);
    }
  });
});
