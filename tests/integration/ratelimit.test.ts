import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

// Le rate-limit (max 100/min en test) ne doit PAS compter les ressources statiques
// (CSS/JS/polices/...), sinon une navigation normale (~8-12 requetes/page) sature le plafond.
describe('rate-limit — exclusion des ressources statiques', () => {
  let app: FastifyInstance;
  beforeAll(async () => { app = await buildApp(); });
  afterAll(async () => { await app.close(); });

  it('150 requetes /app.js → aucune 429 (asset statique exclu du plafond)', async () => {
    let n429 = 0;
    for (let i = 0; i < 150; i++) {
      const r = await app.inject({ method: 'GET', url: '/app.js' });
      if (r.statusCode === 429) n429++;
    }
    expect(n429).toBe(0);
  });

  it('les polices et le CSS sont aussi exclus', async () => {
    let n429 = 0;
    for (const url of ['/assets/app.css', '/fonts/archivo-var.woff2', '/calc/calc.js']) {
      for (let i = 0; i < 60; i++) {
        const r = await app.inject({ method: 'GET', url });
        if (r.statusCode === 429) n429++;
      }
    }
    expect(n429).toBe(0);
  });

  it('les pages HTML restent soumises au rate-limit (429 au-dela du plafond)', async () => {
    let n429 = 0;
    for (let i = 0; i < 160; i++) {
      const r = await app.inject({ method: 'GET', url: '/' });
      if (r.statusCode === 429) n429++;
    }
    expect(n429).toBeGreaterThan(0);
  });

});

/**
 * Instance NEUVE, et c'est indispensable : le compteur du rate-limit est partage par toute
 * l'instance, et les tests ci-dessus ont deja consomme le budget de la meme IP. Avec l'app
 * precedente, les 160 requetes rendaient 160 fois 429 sans qu'un seul 404 ne passe — le test
 * « reussissait » pour la mauvaise raison et n'aurait rien prouve.
 */
describe('rate-limit — un chemin inexistant ne contourne pas le plafond', () => {
  let neuve: FastifyInstance;
  beforeAll(async () => { neuve = await buildApp(); });
  afterAll(async () => { await neuve.close(); });

  it('un chemin INVENTE a extension d asset est compte comme les autres', async () => {
    // L'exemption portait sur la FORME de l'URL, et `allowList` s'execute AVANT le routage :
    // un chemin qui n'existe pas mais finit par « .png » etait exempte, partait en 404, et ce
    // 404 rend une page HTML complete. Mesure : 260 requetes
    // sur `/inexistant-N.png` passent toutes, quand `/inexistant-N` est plafonne des la 81e.
    // Ce n'est pas une affaire de bande passante — les actifs exemptes sont plus lourds que la
    // page 404 — mais un canal de requetes ILLIMITE EN NOMBRE vers un rendu dynamique, et un
    // sondage d'URL sans aucun plafond.
    let n429 = 0;
    let n404 = 0;
    for (let i = 0; i < 160; i++) {
      const r = await neuve.inject({ method: 'GET', url: `/inexistant-${i}.png`, headers: { accept: 'text/html' } });
      if (r.statusCode === 429) n429++;
      if (r.statusCode === 404) n404++;
    }
    expect(n404, 'sous le plafond, le chemin inexistant rend bien 404').toBeGreaterThan(0);
    expect(n429, 'au-dela, il doit etre plafonne comme n importe quel chemin')
      .toBeGreaterThan(0);
  });

  it('une methode SANS ROUTE DECLAREE est plafonnee elle aussi', async () => {
    // Le trou que le premier correctif avait DEPLACE au lieu de fermer.
    //
    // `@fastify/rate-limit` ne pose pas de hook global : il s'accroche par `onRoute` et
    // ajoute son controle au `onRequest` de chaque route declaree. Or Fastify construit le
    // contexte du 404 a partir des seuls hooks d'INSTANCE. Le cas GET le masquait, parce que
    // `@fastify/static` declare `/*` et qu'un GET vers un chemin inexistant matche donc quand
    // meme une vraie route. Aucune route n'existe pour les autres methodes hors /api et
    // /admin. Mesure apres le premier correctif :
    //
    //     GET  /inexistant.png   plafonne des la 201e requete
    //     POST /inexistant       260 sur 260 passent — 9 291 octets chacune, JAMAIS plafonne
    //
    // Sans le `preHandler: app.rateLimit()` sur le gestionnaire 404, ce test echoue.
    let n429 = 0;
    for (let i = 0; i < 160; i++) {
      const r = await neuve.inject({ method: 'POST', url: `/aucune-route-${i}`, headers: { accept: 'text/html' } });
      if (r.statusCode === 429) n429++;
    }
    expect(n429, 'un POST sans route declaree doit compter dans le plafond').toBeGreaterThan(0);
  });

  it('GARDE-FOU : les actifs qui EXISTENT vraiment restent exemptes', async () => {
    // La raison d'etre de l'exemption ne doit pas disparaitre avec le correctif : une page
    // charge huit a douze actifs reels, et les compter ferait sauter le plafond en quelques
    // pages de navigation normale.
    let n429 = 0;
    // Des fichiers du dépôt, pas `/assets/app.css` : il n'existe qu'après `npm run css:build`.
    for (const url of ['/app.js', '/editor/editor.css', '/calc/calc.js']) {
      for (let i = 0; i < 80; i++) {
        const r = await neuve.inject({ method: 'GET', url });
        if (r.statusCode === 429) n429++;
      }
    }
    expect(n429, '240 chargements d actifs reels ne doivent jamais etre plafonnes').toBe(0);
  });
});
