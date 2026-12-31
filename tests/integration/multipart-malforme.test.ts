import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildApp } from '../../src/app.js';

/**
 * LES ENVOIS MULTIPART MALFORMÉS.
 *
 * `@fastify/busboy` lit chaque envoi de fichier, sans connexion préalable : c'est la dépendance
 * la plus exposée. Deux défauts publics de la 3.2.0, corrigés depuis :
 *
 *   - un délimiteur d'une longueur précise, reçu en deux paquets, lançait une BOUCLE INFINIE
 *     (GHSA-xjh9-v7x6-24jw). Une seule requête figeait tout le site, `/api/health` compris,
 *     et le processus restait « vivant » aux yeux de PM2 ;
 *   - un en-tête de partie nommé comme une propriété d'objet JavaScript levait une exception
 *     interne (GHSA-x8mw-p69m-v3mx), soit une réponse 500 au lieu d'un refus 4xx.
 */

const execFileP = promisify(execFile);

let app: FastifyInstance;

describe('envois multipart malformés', () => {
  beforeAll(async () => { app = await buildApp(); await app.ready(); });
  afterAll(async () => { await app.close(); });

  it.each(['__proto__', 'constructor'])(
    'un en-tête de partie nommé « %s » est refusé sans erreur interne',
    async (nom) => {
      const r = await app.inject({
        method: 'POST',
        url: '/api/pdf/merge',
        headers: { 'content-type': 'multipart/form-data; boundary=limite' },
        payload: `--limite\r\n${nom}: x\r\nContent-Disposition: form-data; name="a"\r\n\r\nx\r\n--limite--\r\n`,
      });
      expect(r.statusCode).toBeGreaterThanOrEqual(400);
      expect(r.statusCode).toBeLessThan(500);
    },
  );

  // Dans un processus À PART, tué au bout du délai : une boucle infinie est synchrone, elle
  // bloquerait vitest lui-même, dont le délai de test ne pourrait plus se déclencher.
  // 252 caractères + les 4 que busboy ajoute = 256, la longueur qui débordait d'un octet.
  it.each([251, 252])('un délimiteur de %i caractères ne fige pas le serveur', async (longueur) => {
    const script = `
      import Fastify from 'fastify';
      import multipart from '@fastify/multipart';
      import { Readable } from 'node:stream';
      const app = Fastify();
      await app.register(multipart);
      app.post('/', async (req) => { let n = 0; for await (const p of req.parts()) n += p.value.length; return String(n); });
      const d = 'b'.repeat(${longueur});
      const paquets = [
        '--' + d + '\\r\\nContent-Disposition: form-data; name="a"\\r\\n\\r\\ntexte\\r\\n',
        'x'.repeat(2000) + '\\r\\n--' + d + '--\\r\\n',
      ];
      const r = await app.inject({
        method: 'POST', url: '/',
        headers: { 'content-type': 'multipart/form-data; boundary=' + d },
        payload: Readable.from(paquets.map((p) => Buffer.from(p))),
      });
      process.stdout.write(r.statusCode + ' ' + r.body);
    `;
    const { stdout } = await execFileP(
      process.execPath, ['--input-type=module', '-e', script], { timeout: 15_000, killSignal: 'SIGKILL' },
    );
    // « texte », le retour à la ligne, puis les 2 000 caractères : rien n'est perdu non plus.
    expect(stdout).toBe('200 2007');
  }, 20_000);
});
