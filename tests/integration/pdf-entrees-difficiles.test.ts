import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { buildApp } from '../../src/app.js';
import { assurerFixtures } from '../fixtures/build-pdf.js';
import { sans } from '../programmes.js';

/**
 * Les entrées imparfaites mais BANALES : un PDF protégé par mot de passe, un PDF
 * scanné, un fichier abîmé. Ce ne sont pas des cas exotiques — ce sont ceux sur
 * lesquels les essais ont trouvé tous les défauts réels.
 *
 * Le pire, mesuré ce jour-là : compresser un PDF protégé de 3 pages rendait un PDF
 * d'UNE page VIDE, en code 200, sans un mot. Ghostscript refuse le fichier mais SORT
 * EN CODE 0 en écrivant une souche — rien ne distingue donc l'échec du succès côté
 * appelant. Si le visiteur avait supprimé son original, il l'avait perdu.
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/120.0 Safari/537.36';

let app: FastifyInstance;
let f: Record<string, string>;

const envoyer = async (route: string, chemin: string, champs: Record<string, string> = {}) => {
  const octets = await readFile(chemin);
  const limite = '----vitest';
  const morceaux: Buffer[] = [];
  for (const [k, v] of Object.entries(champs)) {
    morceaux.push(Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  morceaux.push(Buffer.from(
    `--${limite}\r\nContent-Disposition: form-data; name="file"; filename="essai.pdf"\r\n`
    + 'Content-Type: application/pdf\r\n\r\n',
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

/**
 * Délai relevé pour tout ce bloc. Ces tests lancent Ghostscript et qpdf sur de vrais PDF,
 * et la file lourde n'accorde que deux créneaux : quand la suite complète tourne, ils
 * attendent leur tour. Mesuré seul, ce fichier met 8 à 20 secondes pour cinq tests — le
 * délai par défaut de 5 s est donc trop court dès qu'une autre suite occupe la machine.
 *
 * Un test qui clignote est pire qu'un test absent : il fausse le contrôle avant chaque
 * déploiement et finit par être ignoré. La borne est large parce qu'elle ne mesure pas une
 * performance, elle attend seulement qu'un binaire externe rende la main.
 */
describe('PDF — entrées imparfaites mais banales', { timeout: 30_000 }, () => {
  beforeAll(async () => { f = await assurerFixtures(); app = await buildApp(); await app.ready(); });
  afterAll(async () => { await app.close(); });

  it('un PDF protégé est REFUSÉ avec un message qui nomme la solution', async () => {
    // Ces outils passaient par pdf-lib et rendaient « Erreur interne du serveur » :
    // `loadPdf` chargeait avec ignoreEncryption, l'échec survenait plus tard, au premier
    // accès aux pages — hors du try/catch qui devait le rattraper.
    for (const route of ['/api/pdf/rotate', '/api/pdf/crop', '/api/pdf/watermark',
      '/api/pdf/organize', '/api/pdf/split', '/api/pdf/page-numbers']) {
      const r = await envoyer(route, f['chiffre.pdf'], { angle: '90', text: 'X', order: '1', ranges: '1', pages: '1' });
      expect(r.statusCode, `${route} ne doit plus rendre 500`).not.toBe(500);
      expect(r.statusCode).toBeLessThan(500);
      expect(r.body, `${route} doit nommer le déverrouillage`).toContain('Déverrouiller');
    }
  });

  it.skipIf(sans.ghostscript)('COMPRESSER un PDF protégé refuse au lieu de rendre un document vide', async () => {
    const r = await envoyer('/api/pdf/compress', f['chiffre.pdf']);

    // Le cœur du correctif : plus jamais un 200 porteur d'un PDF amputé.
    expect(r.statusCode, 'un succès ici signifierait une perte de données').not.toBe(200);
    expect(r.statusCode).toBeLessThan(500);
    expect(r.body).toContain('Déverrouiller');
  });

  it.skipIf(sans.ghostscript)('un fichier qui n’est pas un PDF donne un message clair, jamais une 500', async () => {
    // Un .xlsx renommé en .pdf : le cas le plus courant de l'erreur d'utilisateur.
    const faux = f['trois-pages.pdf']; // on enverra des octets tronqués ci-dessous
    const octets = (await readFile(faux)).subarray(0, 40); // PDF coupé net = illisible
    const limite = '----vitest';
    const corps = Buffer.concat([
      Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="file"; filename="casse.pdf"\r\n`
        + 'Content-Type: application/pdf\r\n\r\n'),
      octets,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    for (const route of ['/api/pdf/compress', '/api/pdf/to-images', '/api/pdf/pdfa']) {
      const r = await app.inject({
        method: 'POST', url: route,
        headers: { 'content-type': `multipart/form-data; boundary=${limite}`, 'user-agent': UA },
        payload: corps,
      });
      expect(r.statusCode, `${route} ne doit pas rendre 500`).not.toBe(500);
      expect(r.statusCode).toBeLessThan(500);
    }
  });

  it('« Réparer » accepte encore un PDF abîmé — c’est sa raison d’être', async () => {
    // La garde ne doit PAS transformer l'outil de réparation en outil qui refuse tout.
    const octets = (await readFile(f['trois-pages.pdf'])).subarray(0, 900);
    const limite = '----vitest';
    const corps = Buffer.concat([
      Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="file"; filename="abime.pdf"\r\n`
        + 'Content-Type: application/pdf\r\n\r\n'),
      octets,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    const r = await app.inject({
      method: 'POST', url: '/api/pdf/repair',
      headers: { 'content-type': `multipart/form-data; boundary=${limite}`, 'user-agent': UA },
      payload: corps,
    });
    // Réussite attendue, ou à défaut un refus explicite — mais surtout PAS un rejet
    // au motif que le fichier est abîmé.
    expect(r.statusCode).not.toBe(500);
    if (r.statusCode === 200) {
      const doc = await PDFDocument.load(r.rawPayload, { ignoreEncryption: true });
      expect(doc.getPageCount()).toBeGreaterThan(0);
    }
  });

  it.skipIf(sans.ghostscript)('EXTRAIRE LE TEXTE d’un PDF scanné refuse au lieu de livrer 0 octet', async () => {
    // Le cas d'usage le PLUS courant de cet outil, et il rendait un fichier vide en code 200.
    // Le visiteur lisait « ✓ Terminé — texte.txt téléchargé », devait ouvrir le fichier pour
    // découvrir qu'il était vide, et n'apprenait jamais que l'OCR existe.
    const r = await envoyer('/api/pdf/extract-text', f['scanne.pdf']);

    expect(r.statusCode, 'un succès ici veut dire un fichier vide livré').toBe(422);
    expect(r.body, 'le message doit nommer l’outil qui résout le cas').toContain('OCR');
    // « probablement » : une page blanche légitime produit exactement la même sortie qu'un
    // scan — mesuré, 0 octet dans les deux cas. On ne peut donc rien affirmer au visiteur.
    expect(r.body).toContain('probablement');
  });

  it.skipIf(sans.ghostscript)('EXTRAIRE LE TEXTE d’un PDF qui en contient marche toujours', async () => {
    // Le garde-fou ne doit refuser QUE le vide : sans ce test, un prédicat trop large
    // casserait l'outil pour tout le monde sans que rien ne le signale.
    const r = await envoyer('/api/pdf/extract-text', f['trois-pages.pdf']);
    expect(r.statusCode).toBe(200);
    expect(r.rawPayload.length).toBeGreaterThan(20);
  });

  it.skipIf(sans.ghostscript)('PDF EN MARKDOWN hérite du refus, au lieu de sa phrase d’excuse', async () => {
    // pdfToMarkdown appelle extractPdfText : le garde-fou placé au bon endroit couvre les
    // deux outils, et rend inatteignable la phrase « Aucun texte extractible… » qui livrait
    // quand même un fichier.
    const r = await envoyer('/api/pdf/to-markdown', f['scanne.pdf']);
    expect(r.statusCode).toBe(422);
    expect(r.body).toContain('OCR');
  });

  it.skipIf(sans.ghostscript)('PDF VERS TXT rend du vrai texte, plus un fichier de trois octets', async () => {
    // LibreOffice ratait systématiquement cette cible : son import PDF dépose le texte dans
    // des cadres de dessin que l'export texte n'écrit jamais. Mesuré sur ce même fichier :
    // 3 octets en 8,4 s par LibreOffice, contre 249 octets en 0,22 s par Ghostscript.
    const r = await envoyer('/api/pdf/to-office', f['trois-pages.pdf'], { format: 'txt' });

    expect(r.statusCode).toBe(200);
    expect(r.rawPayload.length, 'trois octets = le fichier vide d’avant').toBeGreaterThan(20);
    expect(r.rawPayload.toString('utf8')).toMatch(/\S/);
    expect(r.headers['content-type']).toContain('charset=utf-8');
  });

  it.skipIf(sans.libreoffice)('les autres cibles bureautiques restent servies par LibreOffice', async () => {
    // Le déroutement ne concerne QUE la cible txt : si docx tombait dans la même branche,
    // le visiteur recevrait du texte brut nommé .docx sans que rien ne le signale.
    const r = await envoyer('/api/pdf/to-office', f['trois-pages.pdf'], { format: 'docx' });
    expect(r.statusCode).toBe(200);
    // Signature ZIP : un .docx est une archive, un texte brut n'en serait pas une.
    expect(r.rawPayload.subarray(0, 2).toString('latin1')).toBe('PK');
  });

  it.skipIf(sans.ghostscript)('RÉPARER un fichier qui n’est pas un PDF explique, au lieu de rendre 500', async () => {
    // L'erreur d'utilisateur la plus courante : une image renommée en « .pdf ». Ghostscript
    // sort en code non nul, et sans filet l'échec remontait en « Erreur interne du serveur » —
    // le visiteur croyait le site cassé et partait, alors que c'était son fichier.
    //
    // « Réparer » doit continuer d'accepter un PDF ABÎMÉ : c'est sa raison d'être, et le test
    // suivant le vérifie. Ce refus-ci ne vise que les fichiers d'un AUTRE type.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const limite = '----vitest';
    const corps = Buffer.concat([
      Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="file"; filename="faux.pdf"\r\n`
        + 'Content-Type: application/pdf\r\n\r\n'),
      png,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    const r = await app.inject({
      method: 'POST',
      url: '/api/pdf/repair',
      headers: { 'content-type': `multipart/form-data; boundary=${limite}`, 'user-agent': UA },
      payload: corps,
    });

    expect(r.statusCode, '500 fait croire au visiteur que le site est en panne').not.toBe(500);
    expect(r.statusCode).toBe(422);
    expect(r.body, 'le message doit dire que le fichier n’est pas un PDF').toMatch(/pas .*PDF/i);
  });

  /**
   * Un PDF dont la TABLE DE RÉFÉRENCES est détruite, mais dont les pages restent lisibles.
   *
   * C'est le cas de la table détruite, et il est vicieux : pdf-lib le lit
   * sans broncher — donc tous les contrôles d'ENTRÉE le laissent passer — mais Ghostscript
   * affiche « Couldn't initialise file », « No pages will be processed », SORT EN CODE 0 et
   * écrit une souche d'une seule page vide. Trois outils rendaient ainsi un document blanc
   * en « succès ».
   */
  const pdfXrefCasse = async (): Promise<Buffer> => {
    const octets = await readFile(f['trois-pages.pdf']);
    return Buffer.from(octets.toString('latin1').replace(/startxref\s+\d+/, 'startxref\n999999'), 'latin1');
  };

  const envoyerOctets = async (route: string, octets: Buffer, champs: Record<string, string> = {}) => {
    const limite = '----vitest';
    const morceaux: Buffer[] = [];
    for (const [k, v] of Object.entries(champs)) {
      morceaux.push(Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
    }
    morceaux.push(Buffer.from(
      `--${limite}\r\nContent-Disposition: form-data; name="file"; filename="abime.pdf"\r\n`
      + 'Content-Type: application/pdf\r\n\r\n',
    ));
    morceaux.push(octets, Buffer.from(`\r\n--${limite}--\r\n`));
    return app.inject({
      method: 'POST',
      url: route,
      headers: { 'content-type': `multipart/form-data; boundary=${limite}`, 'user-agent': UA },
      payload: Buffer.concat(morceaux),
    });
  };

  it.skipIf(sans.ghostscript).each([
    ['/api/pdf/compress', 'compresser'],
    ['/api/pdf/pdfa', 'archiver en PDF/A'],
    ['/api/pdf/repair', 'réparer'],
  ])('%s sur un PDF à table détruite refuse au lieu de rendre une page blanche', async (route) => {
    const r = await envoyerOctets(route, await pdfXrefCasse());

    // Le cœur : plus jamais un 200 porteur d'un document amputé. Sur PDF/A c'est encore
    // plus grave — un archivage vide ne se découvre que des années plus tard.
    expect(r.statusCode, 'un succès ici signifierait un document blanc livré').not.toBe(200);
    expect(r.statusCode, '500 ferait croire au visiteur que le site est en panne').not.toBe(500);
    expect(r.statusCode).toBe(422);
    expect(r.body).toMatch(/endommagé/i);
  });

  it.skipIf(sans.ghostscript)('EXTRAIRE LE TEXTE d’un PDF à table détruite explique, au lieu de rendre 500', async () => {
    // Sur ce
    // fichier Ghostscript n'écrit AUCUNE sortie, et le `stat` levait un ENOENT nu qui
    // remontait en « Erreur interne du serveur ».
    //
    // Le message doit renvoyer vers « Réparer », surtout pas vers l'OCR : le PDF n'est pas
    // scanné, il est abîmé, et l'OCR ne l'aiderait en rien.
    const r = await envoyerOctets('/api/pdf/extract-text', await pdfXrefCasse());

    expect(r.statusCode).not.toBe(500);
    expect(r.statusCode).toBe(422);
    expect(r.body).toMatch(/Réparer/i);
    expect(r.body, 'l’OCR ne répare pas un PDF abîmé').not.toMatch(/OCR/i);
  });

  it.skipIf(sans.ghostscript)('COMPRESSER ne rend jamais un fichier plus lourd que l’original', async () => {
    // Ghostscript ne compresse pas : il RÉÉCRIT le document. Sur un PDF déjà léger — un
    // texte, un formulaire, un fichier produit par un générateur — il incorpore des
    // sous-ensembles de polices que l'original n'avait pas, et le résultat gonfle.
    // Mesuré, document de 2 316 octets :
    // ebook 173 %, screen 174 %, printer 443 %. Le profil n'y change rien.
    //
    // Un outil nommé « Compresser » ne peut pas rendre plus lourd : on rend l'original
    // quand la réécriture n'a rien gagné.
    const entree = await readFile(f['trois-pages.pdf']);
    const r = await envoyer('/api/pdf/compress', f['trois-pages.pdf'], { profile: 'ebook' });

    expect(r.statusCode).toBe(200);
    expect(
      r.rawPayload.length,
      `compresser a rendu ${r.rawPayload.length} o pour ${entree.length} o en entrée`,
    ).toBeLessThanOrEqual(entree.length);
  });

  it('un PDF sain traverse toujours les outils sans encombre', async () => {
    // Le contrôle de non-régression : la garde ne doit rien casser du chemin nominal.
    const r = await envoyer('/api/pdf/rotate', f['trois-pages.pdf'], { angle: '90' });
    expect(r.statusCode).toBe(200);
    const doc = await PDFDocument.load(r.rawPayload);
    expect(doc.getPageCount()).toBe(3);
  });
});
