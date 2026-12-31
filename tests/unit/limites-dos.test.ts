import { describe, it, expect } from 'vitest';
import { parseRanges } from '../../src/services/pdf/split.service.js';
import { recordHttp, metricsSnapshot } from '../../src/services/metrics/metrics.service.js';

// `byPage` ne compte plus que les humains. Or un agent VIDE est classe
// robot par `isBot` : sans agent, ces appels ne compteraient plus rien et les tests
// de borne ne testeraient plus la borne.
const UA_HUMAIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
import { AppError } from '../../src/utils/errors.js';

/**
 * Bornes contre le déni de service : aucune requête, même hostile, ne doit figer le processus ni
 * épuiser la mémoire. Aucune ne se déclenche en usage normal.
 *
 * NB : les bornes mémoire des images embarquées (from-images, sign, compare) sont testées à
 * part, dans images-pdf-memoire.test.ts.
 */

describe('R1 — plages de pages bornées en sortie (/api/pdf/split)', () => {
  it('accepte une extraction normale', () => {
    expect(parseRanges('1-3,5', 10)).toEqual([0, 1, 2, 4]);
  });

  it('accepte pile le plafond (1000 indices)', () => {
    expect(parseRanges('1-1000', 1000)).toHaveLength(1000);
  });

  it('LE CORRECTIF : refuse une répétition qui dépasse le plafond', () => {
    // 100 pages répétées 400 fois = 40 000 indices : cas mesuré à ~30 s d'event loop gelée
    // (`addPage` parcourt tout le tableau Kids à chaque insertion → O(N²) 100 % synchrone,
    // que ni les délais nginx ni pm2 n'interrompent).
    const spec = Array.from({ length: 400 }, () => '1-100').join(',');
    expect(spec.length).toBeLessThan(4000); // tient largement dans une requête
    try {
      parseRanges(spec, 100);
      throw new Error('aurait dû être refusé');
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).statusCode).toBe(413);
    }
  });

  it('refuse aussi une plage unique trop large', () => {
    expect(() => parseRanges('1-5000', 5000)).toThrow(AppError);
  });
});

describe('R4 — croissance mémoire bornée des pages suivies', () => {
  type Snap = { topPages: Array<{ page: string; views: number }>; pagesTracked: number };
  const snap = (): Snap => metricsSnapshot() as unknown as Snap;

  it('LE CORRECTIF : une redirection 301 ne crée PAS d’entrée', () => {
    // Le hook de canonicalisation répond 301 à tout chemin libre, et ces 301 échappent au
    // rate-limit (hook de route, `hookIterator` s'arrête dès la réponse envoyée). Chaque URL
    // inventée créait donc une entrée permanente, persistée puis rechargée au démarrage.
    const chemin = '/inventee-' + Math.random().toString(36).slice(2);
    const avant = snap().pagesTracked;
    recordHttp({ method: 'GET', route: chemin, status: 301, ms: 1, ip: '203.0.113.9', ua: UA_HUMAIN });
    // Assertion sur le COMPTEUR, pas sur topPages (tronqué à 12) : indépendante de l'ordre.
    expect(snap().pagesTracked).toBe(avant);
  });

  it('une vraie page en 200 est bien comptée', () => {
    const chemin = '/reelle-' + Math.random().toString(36).slice(2);
    const avant = snap().pagesTracked;
    recordHttp({ method: 'GET', route: chemin, status: 200, ms: 1, ip: '203.0.113.9', ua: UA_HUMAIN });
    expect(snap().pagesTracked).toBe(avant + 1);
  });

  it('LE CORRECTIF : la cardinalité est plafonnée', () => {
    for (let i = 0; i < 2000; i += 1) {
      recordHttp({ method: 'GET', route: `/flood-${i}`, status: 200, ms: 1, ip: '203.0.113.9', ua: UA_HUMAIN });
    }
    expect(snap().pagesTracked).toBeLessThanOrEqual(1200);
  });

  it('le plafond reste AU-DESSUS des 728 pages réelles du site', () => {
    // Un plafond sous la cardinalité légitime amputerait le suivi au lieu de borner l'abus.
    expect(snap().pagesTracked).toBeGreaterThan(728);
  });

  it('une page DÉJÀ connue continue d’être comptée même au plafond', () => {
    const connue = snap().topPages[0]!.page;
    const avant = snap().topPages.find((p) => p.page === connue)!.views;
    recordHttp({ method: 'GET', route: connue, status: 200, ms: 1, ip: '203.0.113.9', ua: UA_HUMAIN });
    expect(snap().topPages.find((p) => p.page === connue)!.views).toBe(avant + 1);
  });
});
