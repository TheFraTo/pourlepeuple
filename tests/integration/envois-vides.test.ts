import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sans } from '../programmes.js';
import type { FastifyInstance } from 'fastify';
import { readFile } from 'node:fs/promises';
import { buildApp } from '../../src/app.js';
import { config } from '../../src/config/env.js';
import { run } from '../../src/utils/exec.js';
import { outputPath } from '../../src/utils/tmp.js';
import { assurerFixtures } from '../fixtures/build-pdf.js';

/**
 * LES ENVOIS VIDES OU QUI NE SONT PAS DES PDF.
 *
 * Un fichier OneDrive ou iCloud « disponible en ligne uniquement » arrive souvent VIDE. Démarrer
 * LibreOffice pour le refuser prend plusieurs secondes et ne dit ni la cause ni le remède.
 *
 * Ce que ces tests tiennent : un fichier vide ou qui n'est pas un PDF est refusé AVANT
 * LibreOffice, avec un message qui nomme la cause — sans pour autant refuser un PDF protégé
 * contre la seule modification, que LibreOffice convertit très bien.
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/120.0 Safari/537.36';

// Le démarrage de LibreOffice coûte plus de 2 s sur le serveur, environ 9 s sur le poste : sous
// ce seuil, la réponse ne peut pas venir de lui.
const AVANT_LIBREOFFICE_MS = 2000;

let app: FastifyInstance;
let f: Record<string, string>;

const envoyerOctets = (route: string, octets: Buffer, champs: Record<string, string> = {}, nom = 'cours.pdf') => {
  const limite = '----vitest';
  const morceaux: Buffer[] = [];
  for (const [k, v] of Object.entries(champs)) {
    morceaux.push(Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  morceaux.push(Buffer.from(
    `--${limite}\r\nContent-Disposition: form-data; name="file"; filename="${nom}"\r\n`
    + 'Content-Type: application/octet-stream\r\n\r\n',
  ));
  morceaux.push(octets);
  morceaux.push(Buffer.from(`\r\n--${limite}--\r\n`));
  return app.inject({
    method: 'POST',
    url: route,
    headers: { 'content-type': `multipart/form-data; boundary=${limite}`, 'user-agent': UA },
    payload: Buffer.concat(morceaux),
  });
};

describe('envois vides ou qui ne sont pas des PDF', { timeout: 60_000 }, () => {
  beforeAll(async () => { f = await assurerFixtures(); app = await buildApp(); await app.ready(); });
  afterAll(async () => { await app.close(); });

  it('PDF en Word refuse un fichier vide, avant LibreOffice, en nommant la cause', async () => {
    const debut = Date.now();
    const r = await envoyerOctets('/api/pdf/to-office', Buffer.alloc(0), { format: 'docx' });

    expect(r.statusCode).toBe(422);
    expect(r.json().message).toContain('vide');
    expect(r.json().message).toContain('OneDrive');
    expect(Date.now() - debut, 'le refus doit précéder LibreOffice').toBeLessThan(AVANT_LIBREOFFICE_MS);
  });

  it('PDF en Word refuse un fichier qui n’est pas un PDF, avant LibreOffice', async () => {
    // Le cas courant : une archive (un .xlsx, un .docx) renommée en .pdf.
    const archive = Buffer.concat([Buffer.from('PK\u0003\u0004', 'latin1'), Buffer.alloc(300, 1)]);
    const debut = Date.now();
    const r = await envoyerOctets('/api/pdf/to-office', archive, { format: 'docx' });

    expect(r.statusCode).toBe(422);
    expect(r.json().message).toContain('pas un PDF valide');
    expect(Date.now() - debut).toBeLessThan(AVANT_LIBREOFFICE_MS);
  });

  it.skipIf(sans.libreoffice)('PDF en Word nomme le déverrouillage quand un mot de passe bloque l’ouverture', async () => {
    const r = await envoyerOctets('/api/pdf/to-office', await readFile(f['chiffre.pdf']), { format: 'docx' });
    expect(r.statusCode).toBe(422);
    expect(r.json().message).toContain('Déverrouiller');
  });

  it.skipIf(sans.libreoffice || sans.qpdf)('PDF en Word convertit toujours un PDF protégé contre la seule modification', async () => {
    // La régression que la relecture a empêchée : valider avec pdf-lib aurait refusé ce PDF
    // (pdf-lib voit le chiffrement, pas sa nature), alors que LibreOffice l'ouvre sans mot de
    // passe. Un formulaire administratif « protégé » est très souvent de ce type.
    const protege = outputPath('modification-seule.pdf');
    await run(config.qpdf.bin, ['--encrypt', '', 'proprietaire', '256', '--modify=none', '--annotate=n', '--form=n', '--assemble=n', '--', f['trois-pages.pdf']!, protege]);

    const r = await envoyerOctets('/api/pdf/to-office', await readFile(protege), { format: 'docx' });
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    expect(r.rawPayload.subarray(0, 2).toString('latin1')).toBe('PK');
  });

  it('les outils PDF qui valident déjà leur entrée disent eux aussi « vide »', async () => {
    // `loadPdf` et `refuserSiProtege` : leur message valait « n'est pas un PDF valide » pour
    // un fichier vide, exact mais inutile pour qui croit envoyer un vrai PDF.
    for (const route of ['/api/pdf/rotate', '/api/pdf/repair']) {
      const r = await envoyerOctets(route, Buffer.alloc(0), { angle: '90' });
      expect(r.statusCode, route).toBe(422);
      expect(r.json().message, route).toContain('vide');
    }
  });

  it('Office en PDF refuse un document vide au lieu de rendre une page blanche', async () => {
    // mesuré sous Linux avant correctif : un .docx de 0 octet donnait un PDF d'une page
    // blanche, en 200 — un fichier vide livré comme un succès.
    const debut = Date.now();
    const r = await envoyerOctets('/api/pdf/from-office', Buffer.alloc(0), {}, 'lettre.docx');
    expect(r.statusCode).toBe(422);
    expect(r.json().message).toContain('vide');
    expect(Date.now() - debut, 'le refus doit précéder LibreOffice').toBeLessThan(AVANT_LIBREOFFICE_MS);
  });

});

describe('les textes du navigateur', () => {
  it('chaque langue porte toutes les chaînes du français', async () => {
    // Une clé absente d'une langue ne se voit pas en français : elle fait planter le
    // navigateur du visiteur arabe ou chinois au moment précis où le message devait
    // s'afficher (`W.emptyFile is not a function`). On compare donc les clés des six blocs.
    const source = await readFile('public/app.js', 'utf8');
    const debut = source.indexOf('const W_STR = {');
    const fin = source.indexOf('\nconst W = W_STR[LANG]');
    expect(debut).toBeGreaterThan(-1);
    expect(fin).toBeGreaterThan(debut);
    const W_STR = new Function(`${source.slice(debut, fin)}\nreturn W_STR;`)() as Record<string, Record<string, unknown>>;

    const cles = (l: string) => Object.keys(W_STR[l] ?? {}).sort();
    expect(Object.keys(W_STR).sort()).toEqual(['ar', 'en', 'es', 'fr', 'tr', 'zh']);
    for (const l of ['en', 'es', 'ar', 'zh', 'tr']) {
      expect(cles(l), `clés manquantes ou en trop en « ${l} »`).toEqual(cles('fr'));
    }
    for (const l of Object.keys(W_STR)) {
      const message = (W_STR[l]!.emptyFile as (n: string) => string)('cours.pdf, td.pdf');
      expect(message, l).toContain('cours.pdf, td.pdf');
      expect(message, l).toContain('OneDrive');
    }
  });
});
