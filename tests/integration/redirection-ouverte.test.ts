import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

/**
 * Redirection ouverte :
 *
 *   GET https://pourlepeuple.fr//example.org/  →  301 Location: //example.org
 *
 * Deux barres obliques en tête de chemin, recopiées telles quelles dans `Location`, ne forment
 * pas un chemin mais une URL PROTOCOLE-RELATIVE : le navigateur y lit un nom de domaine. Un
 * lien commençant par « https://pourlepeuple.fr// » menait donc chez n'importe qui, tout en
 * ayant l'air d'un lien du site — exactement ce que cherche un hameçonnage.
 *
 * La barre oblique INVERSE mène au même résultat, les navigateurs la normalisant en barre
 * normale avant de résoudre l'URL.
 */
describe('redirection ouverte', () => {
  let app: FastifyInstance;
  beforeAll(async () => { app = await buildApp(); });
  afterAll(async () => { await app.close(); });

  const cibles = [
    '//example.org/',
    '//example.org',
    '///example.org/',
    '/\\example.org/',
    '//example.org/chemin?a=1',
    '//attaquant.test/',
  ];

  for (const url of cibles) {
    it(`« ${url} » ne renvoie jamais le visiteur hors du site`, async () => {
      const r = await app.inject({ method: 'GET', url });
      const destination = r.headers.location;
      if (destination === undefined) return;   // pas de redirection : très bien aussi

      const d = String(destination);
      // Ce qui compte n'est pas le TEXTE de la destination — « /example.org » est un chemin
      // parfaitement légitime de notre site, qui rendra un 404 — mais le domaine où le
      // navigateur atterrit. On vérifie donc en RÉSOLVANT l'URL comme il le ferait.
      expect(d, 'une destination protocole-relative désigne un domaine, pas un chemin')
        .not.toMatch(/^[/\\]{2,}/);
      expect(new URL(d, 'https://pourlepeuple.fr').origin).toBe('https://pourlepeuple.fr');
    });
  }

  it('la redirection légitime du slash final continue de fonctionner', async () => {
    // Garde-fou : le correctif ne doit pas casser la canonisation des URL, qui compte pour
    // le référencement.
    const r = await app.inject({ method: 'GET', url: '/outils/' });
    expect(r.statusCode).toBe(301);
    expect(r.headers.location).toBe('/outils');
  });

  it('la query string est préservée', async () => {
    const r = await app.inject({ method: 'GET', url: '/outils/?lang=en' });
    expect(r.headers.location).toBe('/outils?lang=en');
  });

  it('les routes d’API ne sont jamais redirigées', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/inexistant/' });
    expect(r.headers.location).toBeUndefined();
  });
});
