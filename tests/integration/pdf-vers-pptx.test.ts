import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { makePng, post } from '../helpers.js';
import { TOOL_PAGES, FR_KEYWORDS } from '../../src/config/tools.js';
import { toolTrans, type Locale } from '../../src/config/i18n.js';
import { lireZip } from '../../src/utils/zip.js';

/**
 * « PDF en PowerPoint » — une page, une diapositive.
 *
 * La conversion exige Ghostscript ET LibreOffice. Ils sont présents sur ce poste comme sur le
 * serveur, et le test fait donc une vraie conversion de bout en bout — mais il accepte aussi
 * le 503, comme le font déjà ceux de pandoc, pour rester exécutable sur une machine qui n'a
 * pas ces binaires.
 *
 * La chaîne a été validée SUR LE SERVEUR avant déploiement : un A4 portrait donne trois
 * diapositives 595 × 842 pt, un 16/9 en donne deux à 960 × 540, et LibreOffice relit sa propre
 * production sans broncher.
 *
 * Les trois premiers tests, eux, tiennent sans aucun binaire : ils verrouillent l'inscription
 * au catalogue dans les six langues — un outil sans traduction disparaît en silence.
 */

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

describe('PDF en PowerPoint — inscription au catalogue', () => {
  it('la page française existe, avec ses mots-clés', () => {
    const page = TOOL_PAGES.find((t) => t.id === 'pdf-to-pptx');
    expect(page, 'sans page, l’outil est injoignable et invisible des moteurs').toBeDefined();
    expect(page!.path).toBe('/pdf/en-powerpoint');
    expect(FR_KEYWORDS['pdf-to-pptx']?.length ?? 0).toBeGreaterThanOrEqual(4);
  });

  it('les cinq autres langues ont leur traduction', () => {
    // Un outil sans traduction DISPARAÎT simplement des listes de sa langue — sans erreur,
    // sans trace. Le vérifier ici est le seul moyen de s'en apercevoir.
    for (const l of ['en', 'es', 'ar', 'zh', 'tr'] as Locale[]) {
      const tr = toolTrans(l, 'pdf-to-pptx');
      expect(tr, `traduction ${l} manquante`).not.toBeNull();
      expect(tr!.slug.length, `slug ${l} vide`).toBeGreaterThan(3);
      expect(tr!.faq.length, `FAQ ${l} vide`).toBeGreaterThan(0);
    }
  });

  it('le widget du catalogue pointe sur la bonne route', async () => {
    const { readFile } = await import('node:fs/promises');
    const app_js = await readFile('public/app.js', 'utf8');
    expect(app_js).toContain("id: 'pdf-to-pptx'");
    expect(app_js).toContain("endpoint: '/api/pdf/to-pptx'");
  });
});

describe('PDF en PowerPoint — conversion', () => {
  it('un PDF de trois pages donne une présentation (ou 503 sans LibreOffice)', async () => {
    // Pages DISTINCTES, et c'est délibéré : avec trois pages identiques, LibreOffice
    // mutualise l'image et n'en range qu'une seule dans l'archive — comportement correct,
    // mais qui empêche de vérifier qu'une image a bien été produite POUR CHAQUE page.
    // La première version de ce test utilisait `makePdf(3)`, dont les pages sont vides et
    // donc identiques, et échouait en accusant le service à tort.
    const doc = await PDFDocument.create();
    const police = await doc.embedFont(StandardFonts.Helvetica);
    for (const mot of ['PREMIERE', 'DEUXIEME', 'TROISIEME']) {
      const p = doc.addPage([400, 300]);
      p.drawText(mot, { x: 40, y: 150, size: 32, font: police });
    }
    const pdf = Buffer.from(await doc.save());

    const res = await post(app, '/api/pdf/to-pptx', [
      { field: 'file', buffer: pdf, filename: 'doc.pdf', contentType: 'application/pdf' },
    ]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode !== 200) return;

    expect(res.headers['content-type']).toContain('presentationml.presentation');
    const octets = Buffer.from(res.rawPayload);
    // Un PPTX est une archive : on vérifie qu'elle en est une, et qu'elle porte bien trois
    // diapositives — pas seulement qu'elle pèse quelque chose.
    const entrees = lireZip(octets).map((e) => e.nom);
    expect(entrees).toContain('[Content_Types].xml');
    expect(entrees).toContain('ppt/presentation.xml');
    const diapos = entrees.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    expect(diapos, 'une page du PDF = une diapositive').toHaveLength(3);
    // Chaque diapositive porte l'image de sa page.
    expect(entrees.filter((n) => n.startsWith('ppt/media/')).length).toBeGreaterThanOrEqual(3);
  }, 180_000);

  it('une page PAYSAGE dans un document portrait n’est pas déformée', async () => {
    // Le cas le plus courant après le document homogène : un tableau ou un schéma en paysage
    // au milieu d'un document portrait. La première version étirait cette page pour remplir
    // la diapositive — mesuré, une page 842 × 595 ressortait au rapport
    // 0,707 au lieu de 1,415, sur un outil qui promet la fidélité.
    //
    // PowerPoint n'ayant qu'une taille de diapositive pour tout le document, la page paysage
    // est désormais INSCRITE dedans, centrée, avec des marges — pas étirée.
    const doc = await PDFDocument.create();
    const police = await doc.embedFont(StandardFonts.Helvetica);
    for (const [nom, l, h] of [['portrait', 400, 560], ['PAYSAGE', 560, 400], ['portrait', 400, 560]] as Array<[string, number, number]>) {
      const p = doc.addPage([l, h]);
      p.drawText(nom, { x: 30, y: h - 80, size: 24, font: police });
    }
    const res = await post(app, '/api/pdf/to-pptx', [
      { field: 'file', buffer: Buffer.from(await doc.save()), filename: 'mixte.pdf', contentType: 'application/pdf' },
    ]);
    expect([200, 503]).toContain(res.statusCode);
    if (res.statusCode !== 200) return;

    const octets = Buffer.from(res.rawPayload);
    const lire = (nom: string): string =>
      lireZip(octets).find((e) => e.nom === nom)!.donnees.toString('utf8');

    // La diapositive prend le format DOMINANT — ici le portrait, deux pages sur trois.
    const sldSz = /<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/.exec(lire('ppt/presentation.xml'))!;
    const rapportDiapo = Number(sldSz[1]) / Number(sldSz[2]);
    expect(rapportDiapo, 'format dominant = portrait').toBeCloseTo(400 / 560, 2);

    // Le cadre image de CHAQUE diapositive garde le rapport de SA page.
    const rapportImage = (slide: number): number => {
      const xfrm = [...lire(`ppt/slides/slide${slide}.xml`)
        .matchAll(/<a:ext\s+cx="(\d+)"\s+cy="(\d+)"\s*\/>/g)]
        .map((m) => [Number(m[1]), Number(m[2])] as const)
        .filter(([cx, cy]) => cx > 0 && cy > 0);
      return xfrm[0]![0] / xfrm[0]![1];
    };
    expect(rapportImage(1), 'page 1 portrait').toBeCloseTo(400 / 560, 2);
    expect(rapportImage(2), 'page 2 PAYSAGE, inscrite sans déformation').toBeCloseTo(560 / 400, 2);
    expect(rapportImage(3), 'page 3 portrait').toBeCloseTo(400 / 560, 2);
  }, 180_000);

  it('le plafond refuse AVANT de faire le travail, pas après', async () => {
    // Le défaut le plus grave de la première version, trouvé par une relecture adversariale.
    // Le compte des pages se faisait APRÈS que Ghostscript les ait toutes rendues : un PDF de
    // milliers de pages quasi vides — quelques kilo-octets, donc très loin du plafond de
    // téléversement — tenait un créneau de la file lourde pendant 180 secondes, écrivait des
    // centaines de mégaoctets, puis rendait 413. Deux requêtes suffisaient à envoyer tous les
    // autres traitements du site en 503.
    //
    // Ce test se mesure au CHRONOMÈTRE : un refus quasi instantané prouve que le rendu n'a
    // pas eu lieu. Contre l'ancien code, il dépasse largement la seconde.
    const doc = await PDFDocument.create();
    for (let i = 0; i < 150; i += 1) doc.addPage([595, 842]);
    const octets = Buffer.from(await doc.save());
    expect(octets.length, 'le document doit rester minuscule : c’est tout le problème')
      .toBeLessThan(200_000);

    const t0 = Date.now();
    const res = await post(app, '/api/pdf/to-pptx', [
      { field: 'file', buffer: octets, filename: 'long.pdf', contentType: 'application/pdf' },
    ]);
    const ms = Date.now() - t0;

    expect(res.statusCode).toBe(413);
    expect(res.body).toContain('Diviser un PDF');
    expect(ms, 'un refus lent signifie que le travail a quand même eu lieu').toBeLessThan(3000);
  }, 60_000);

  it('refuse proprement un fichier qui n’est pas un PDF', async () => {
    const png = await makePng(20, 20);
    const res = await post(app, '/api/pdf/to-pptx', [
      { field: 'file', buffer: png, filename: 'photo.png', contentType: 'image/png' },
    ]);
    expect([400, 415, 422, 503]).toContain(res.statusCode);
    expect(res.statusCode, 'jamais une erreur interne sur une entrée invalide').toBeLessThan(500);
  }, 60_000);
});
