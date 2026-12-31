import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { metricsSnapshot } from '../../src/services/metrics/metrics.service.js';

/**
 * La clé des compteurs est le MOTIF de route Fastify, plus l'URL brute du client.
 *
 * Ces tests passent par la vraie couche HTTP — c'est indispensable : le changement vit
 * dans le hook `onResponse` de `app.ts`, et appeler `recordHttp` directement ne
 * prouverait rien de ce qui se passe réellement en production.
 *
 * Deux pièges que ces tests verrouillent :
 *   1. @fastify/static est monté sur un joker `/*`. Sans garde, chaque CSS, police et
 *      image compterait comme une page vue — une page d'outil en vaudrait sept.
 *   2. `byTool` n'a AUCUNE borne de cardinalité. Tant que l'outil était déduit de l'URL
 *      brute, chaque faux slug posté créait une entrée permanente, persistée sur le
 *      disque et rechargée au démarrage suivant.
 */

const UA_HUMAIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/120.0 Safari/537.36';

type Snap = {
  topPages: Array<{ page: string; views: number }>;
  byTool: Array<{ tool: string; ok: number; ko: number }>;
  pagesTracked: number;
  totals: { treatments: number };
};

const snap = () => metricsSnapshot() as unknown as Snap;
const vues = (page: string): number => snap().topPages.find((p) => p.page === page)?.views ?? 0;

describe('collecte — la clé est le motif de route', () => {
  let app: FastifyInstance;
  beforeAll(async () => { app = await buildApp(); await app.ready(); });
  afterAll(async () => { await app.close(); });

  it('une page et ses six ressources statiques ne comptent qu’UNE page vue', async () => {
    const avant = vues('/pdf/fusionner');
    const pagesAvant = snap().pagesTracked;

    const h = { 'user-agent': UA_HUMAIN };
    await app.inject({ method: 'GET', url: '/pdf/fusionner', headers: h });
    for (const ressource of ['/app.js', '/assets/app.css', '/fonts/archivo-var.woff2',
      '/og.png', '/favicon.ico', '/site.webmanifest']) {
      await app.inject({ method: 'GET', url: ressource, headers: h });
    }

    expect(vues('/pdf/fusionner')).toBe(avant + 1);
    // Et surtout : le joker `/*` ne doit apparaître NULLE PART dans les pages.
    expect(snap().topPages.map((p) => p.page)).not.toContain('/*');
    expect(snap().pagesTracked).toBe(pagesAvant + 1);
  });

  it('les URL inexistantes n’entrent pas dans les compteurs de pages', async () => {
    const pagesAvant = snap().pagesTracked;
    const h = { 'user-agent': UA_HUMAIN };
    for (const scan of ['/wp-login.php', '/cette-page-nexiste-pas', '/.env',
      '/admin.php', '/vendor/phpunit', '/inexistant-2', '/inexistant-3']) {
      await app.inject({ method: 'GET', url: scan, headers: h });
    }
    // Aucune page nouvelle, et surtout aucune trace du jeton des requêtes sans motif.
    expect(snap().pagesTracked).toBe(pagesAvant);
    const pages = snap().topPages.map((p) => p.page);
    expect(pages).not.toContain('(sans motif)');
    expect(pages.some((p) => p.includes('wp-login'))).toBe(false);
  });


  it('les pages réelles sont bien enregistrées sous leur motif, y compris traduites', async () => {
    const h = { 'user-agent': UA_HUMAIN };
    for (const p of ['/', '/pdf', '/image/convertir']) {
      await app.inject({ method: 'GET', url: p, headers: h });
    }
    const pages = snap().topPages.map((x) => x.page);
    for (const p of ['/', '/pdf', '/image/convertir']) expect(pages).toContain(p);
  });

  it('les compteurs à clés fixes enregistrent langue, heure et ressources', async () => {
    const h = { 'user-agent': UA_HUMAIN };
    const avant = metricsSnapshot() as unknown as {
      locales: Record<string, number>; hours: number[];
      assets: { css: number; js: number; css304: number; js304: number };
      statusHumains: Record<string, number>;
    };

    await app.inject({ method: 'GET', url: '/en/pdf/merge-pdf', headers: h });
    await app.inject({ method: 'GET', url: '/app.js', headers: h });
    await app.inject({ method: 'GET', url: '/assets/app.css', headers: h });

    const apres = metricsSnapshot() as unknown as typeof avant;

    // La langue se déduit du MOTIF de route, donc sa cardinalité est fixe : six clés.
    expect(apres.locales.en ?? 0).toBe((avant.locales.en ?? 0) + 1);
    expect(Object.keys(apres.locales).every((l) => ['fr', 'en', 'es', 'ar', 'zh', 'tr'].includes(l))).toBe(true);

    // 24 cases, toujours 24 — et la somme a bougé.
    expect(apres.hours).toHaveLength(24);
    const somme = (t: number[]) => t.reduce((a, b) => a + b, 0);
    expect(somme(apres.hours)).toBeGreaterThan(somme(avant.hours));

    // CSS et JS arrivent tous deux sous le joker `/*` : seul le jeton borné passé par
    // app.ts permet de les distinguer. C'est le seul indicateur d'humanité honnête
    // accessible côté serveur — un robot ne charge presque jamais les ressources.
    expect(apres.assets.js).toBe(avant.assets.js + 1);
    expect(apres.assets.css).toBe(avant.assets.css + 1);

    // Les statuts humains sont comptés à part du byStatus global, qui noie les vraies
    // erreurs sous les 404 des scanners.
    expect(apres.statusHumains['200'] ?? 0).toBeGreaterThan(avant.statusHumains['200'] ?? 0);
  });

  it('un robot ne pollue plus le classement des pages les plus vues', async () => {
    const avant = vues('/qr');
    await app.inject({
      method: 'GET', url: '/qr',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
    });
    expect(vues('/qr')).toBe(avant); // le robot n'a rien ajouté
    await app.inject({ method: 'GET', url: '/qr', headers: { 'user-agent': UA_HUMAIN } });
    expect(vues('/qr')).toBe(avant + 1); // l'humain, si
  });
});

/**
 * Instance DÉDIÉE, et la raison vaut d'être écrite.
 *
 * Ce test envoie 200 requêtes vers des routes qui n'existent pas. Grâce au
 * `preHandler: app.rateLimit()` du gestionnaire 404, elles CONSOMMENT le
 * budget de l'IP, et les tests suivants du même fichier recevaient des 429 : trois d'entre eux
 * sont tombés, non parce qu'ils étaient faux, mais parce qu'ils héritaient d'un budget épuisé.
 *
 * Isoler ce test est la bonne réponse : il vérifie la cardinalité des compteurs, pas le
 * plafond, et il ne doit rien coûter à ses voisins.
 */
describe('collecte — un slug d’outil inventé ne crée pas d’entrée', () => {
  let seule: FastifyInstance;
  beforeAll(async () => { seule = await buildApp(); await seule.ready(); });
  afterAll(async () => { await seule.close(); });

  it('deux cents faux slugs ne créent aucune clé (le trou de déni de service)', async () => {
    const outilsAvant = snap().byTool.length;
    const traitementsAvant = snap().totals.treatments;

    for (let i = 0; i < 200; i += 1) {
      await seule.inject({
        method: 'POST',
        url: `/api/pdf/outil-invente-${i}`,
        headers: { 'user-agent': UA_HUMAIN, 'content-type': 'application/json' },
        payload: {},
      });
    }

    // Avant le correctif, ces 200 appels créaient 200 clés persistées à vie.
    expect(snap().byTool.length).toBe(outilsAvant);
    expect(snap().totals.treatments).toBe(traitementsAvant);
  });
});
