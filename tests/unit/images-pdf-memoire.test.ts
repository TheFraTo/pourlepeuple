import { describe, it, expect, beforeAll } from 'vitest';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';
import { imagesToPdf } from '../../src/services/pdf/from-images.service.js';
import { signPdfVisual } from '../../src/services/pdf/sign-visual.service.js';
import { cadreCommun, comparePdfs } from '../../src/services/pdf/compare.service.js';
import { config } from '../../src/config/env.js';
import { isBinaryAvailable } from '../../src/utils/exec.js';

/**
 * Ticket #25 — un seul petit envoi pouvait saturer la mémoire du serveur.
 *
 * `embedPng` de pdf-lib décode l'image entière en JavaScript et garde les pixels jusqu'à
 * `save()` : 1,3 Go pour un PNG uni de 99 Mpx qui pèse 0,4 Mo, et le site figé pendant 6 s.
 *
 * Les images géantes d'ici n'ont qu'un EN-TÊTE, sans pixels : le refus doit venir de la seule
 * lecture des dimensions, et un plafond retiré par erreur ne fera pas tomber la machine.
 */

const SIGNATURE_PNG = Buffer.from('89504e470d0a1a0a', 'hex');

function bloc(type: string, donnees: Buffer): Buffer {
  const b = Buffer.alloc(12 + donnees.length);
  b.writeUInt32BE(donnees.length, 0);
  b.write(type, 4, 'latin1');
  donnees.copy(b, 8);
  b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + donnees.length)), 8 + donnees.length);
  return b;
}

function entete(l: number, h: number, profondeur = 8, type = 2): Buffer {
  const d = Buffer.alloc(13);
  d.writeUInt32BE(l, 0);
  d.writeUInt32BE(h, 4);
  d[8] = profondeur;
  d[9] = type;
  return bloc('IHDR', d);
}

/** PNG qui ANNONCE des dimensions sans porter les pixels. */
function pngAnnonce(l: number, h: number): Buffer {
  return Buffer.concat([
    SIGNATURE_PNG, entete(l, h), bloc('IDAT', zlib.deflateSync(Buffer.alloc(16))), bloc('IEND', Buffer.alloc(0)),
  ]);
}

/** PNG animé de deux vues, rouge puis bleue. */
function pngAnime(l: number, h: number): Buffer {
  const vue = (r: number, v: number, b: number): Buffer => {
    const ligne = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: l }, () => Buffer.from([r, v, b])))]);
    return zlib.deflateSync(Buffer.concat(Array.from({ length: h }, () => ligne)));
  };
  const fctl = (sequence: number): Buffer => {
    const d = Buffer.alloc(26);
    d.writeUInt32BE(sequence, 0);
    d.writeUInt32BE(l, 4);
    d.writeUInt32BE(h, 8);
    d.writeUInt16BE(1, 20);
    d.writeUInt16BE(10, 22);
    return bloc('fcTL', d);
  };
  const actl = Buffer.alloc(8);
  actl.writeUInt32BE(2, 0);
  return Buffer.concat([
    SIGNATURE_PNG, entete(l, h), bloc('acTL', actl),
    fctl(0), bloc('IDAT', vue(255, 0, 0)),
    fctl(1), bloc('fdAT', Buffer.concat([Buffer.from([0, 0, 0, 2]), vue(0, 0, 255)])),
    bloc('IEND', Buffer.alloc(0)),
  ]);
}

async function ecrire(nom: string, contenu: Buffer): Promise<string> {
  const p = outputPath(nom);
  await writeFile(p, contenu);
  return p;
}

/**
 * Pixels d'un objet image du PDF. Lit les deux formes : le flux compressé tel quel (ce
 * qu'écrit pdf-lib) et le flux à prédicteur PNG (`DecodeParms`), ce qui permet de vérifier
 * que les pixels sont les mêmes qu'avant le correctif.
 */
async function pixelsDuFlux(flux: PDFRawStream): Promise<Buffer> {
  const nombre = (cle: string): number => (flux.dict.lookup(PDFName.of(cle)) as PDFNumber).asNumber();
  const contenu = Buffer.from(flux.getContents());
  if (!flux.dict.has(PDFName.of('DecodeParms'))) return zlib.inflateSync(contenu);
  const gris = flux.dict.lookup(PDFName.of('ColorSpace'))!.toString() === '/DeviceGray';
  const png = Buffer.concat([
    SIGNATURE_PNG,
    entete(nombre('Width'), nombre('Height'), nombre('BitsPerComponent'), gris ? 0 : 2),
    bloc('IDAT', contenu),
    bloc('IEND', Buffer.alloc(0)),
  ]);
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  // sharp peut rendre un gris sur trois canaux égaux : on n'en garde qu'un.
  return gris ? Buffer.from(data.filter((_, i) => i % info.channels === 0)) : data;
}

async function imageDeLaPage(pdf: string, page = 0): Promise<{ couleurs: PDFRawStream; masque?: PDFRawStream }> {
  const doc = await PDFDocument.load(await readFile(pdf));
  const objets = doc.getPage(page).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
  const couleurs = objets.lookup(objets.keys()[0]!) as PDFRawStream;
  return { couleurs, masque: couleurs.dict.lookup(PDFName.of('SMask')) as PDFRawStream | undefined };
}

const statut = (attendu: number) => expect.objectContaining({ name: 'AppError', statusCode: attendu });

let anime = '';
beforeAll(async () => {
  await ensureDirs();
  anime = await ecrire('mem-anime.png', pngAnime(4, 3));
});

describe('Images en PDF — plafond de pixels', () => {
  // 4 × 81 Mpx, plus les 12 pixels de l'image animée : 325, arrondi au-dessus.
  it('refuse en 413 un envoi dont le TOTAL est trop lourd, sans rien décoder', async () => {
    // Chaque image tient sous la limite commune de 100 Mpx ; c'est leur somme qui déborde.
    // L'image animée passe en premier : l'ancien code s'y arrêtait, donc sans jamais
    // décoder les suivantes.
    const grande = await ecrire('mem-81.png', pngAnnonce(9000, 9000));
    const envoi = [anime, grande, grande, grande, grande];
    await expect(imagesToPdf(envoi)).rejects.toEqual(statut(413));
    await expect(imagesToPdf(envoi)).rejects.toThrow(/325 mégapixels.*maximum 300/);
  });

  it('refuse en 413 une image seule au-dessus de la limite commune', async () => {
    const enorme = await ecrire('mem-121.png', pngAnnonce(11_000, 11_000));
    await expect(imagesToPdf([anime, enorme])).rejects.toEqual(statut(413));
  });

  it('accepte vingt photos JPEG ordinaires, même au-delà de 300 Mpx au total', async () => {
    // pdf-lib recopie un JPEG tel quel, sans le décoder : ses pixels ne coûtent rien.
    const photo = await ecrire('mem-photo.jpg', await sharp({
      create: { width: 5000, height: 4000, channels: 3, background: { r: 90, g: 140, b: 60 } },
    }).jpeg().toBuffer());
    const pdf = await imagesToPdf(Array.from({ length: 20 }, () => photo));
    expect((await PDFDocument.load(await readFile(pdf))).getPageCount()).toBe(20);
  });

  it('accepte vingt captures d’écran PNG', async () => {
    const capture = await ecrire('mem-capture.png', await sharp({
      create: { width: 1920, height: 1080, channels: 4, background: { r: 30, g: 60, b: 90, alpha: 1 } },
    }).png().toBuffer());
    const pdf = await imagesToPdf(Array.from({ length: 20 }, () => capture));
    expect((await PDFDocument.load(await readFile(pdf))).getPageCount()).toBe(20);
  });

  it('un PNG abîmé est refusé en 422, pas en erreur interne', async () => {
    const abime = await ecrire('mem-abime.png', pngAnnonce(64, 64));
    await expect(imagesToPdf([abime])).rejects.toEqual(statut(422));
  });
});

describe('Images en PDF — les pixels restent exacts', () => {
  it('un PNG animé donne sa première vue, au lieu d’une erreur interne', async () => {
    const { couleurs } = await imageDeLaPage(await imagesToPdf([anime]));
    expect([...(await pixelsDuFlux(couleurs)).subarray(0, 3)]).toEqual([255, 0, 0]);
  });

  it('couleurs et transparence sont conservées au pixel près', async () => {
    const l = 37;
    const h = 23;
    const rgba = Buffer.from(Array.from({ length: l * h * 4 }, (_, i) => (i * 73 + (i >> 5) * 11) % 256));
    const src = await ecrire('mem-alpha.png', await sharp(rgba, { raw: { width: l, height: h, channels: 4 } }).png().toBuffer());
    const { couleurs, masque } = await imageDeLaPage(await imagesToPdf([src]));
    expect(await pixelsDuFlux(couleurs)).toEqual(Buffer.from(rgba.filter((_, i) => i % 4 !== 3)));
    expect(masque, 'la transparence a disparu').toBeDefined();
    expect(await pixelsDuFlux(masque!)).toEqual(Buffer.from(rgba.filter((_, i) => i % 4 === 3)));
  });

  it.each([
    ['gris et alpha', (s: sharp.Sharp) => s.toColourspace('b-w').png()],
    ['16 bits et alpha', (s: sharp.Sharp) => s.toColourspace('rgb16').png()],
    ['palette transparente', (s: sharp.Sharp) => s.png({ palette: true })],
  ])('PNG %s : le masque garde la transparence', async (_nom, encoder) => {
    const src = await ecrire('mem-masque.png', await encoder(sharp({
      create: { width: 31, height: 17, channels: 4, background: { r: 120, g: 120, b: 120, alpha: 0.4 } },
    })).toBuffer());
    const { couleurs, masque } = await imageDeLaPage(await imagesToPdf([src]));
    expect(new Set(await pixelsDuFlux(couleurs))).toEqual(new Set([120]));
    // En 16 bits, l'alpha exact vaut 101,6 : sharp tronque à 101, pdf-lib donnait 102.
    for (const v of new Set(await pixelsDuFlux(masque!))) expect(Math.abs(v - 102)).toBeLessThanOrEqual(1);
  });

  it('un PNG opaque n’a pas de masque, même s’il porte un canal alpha', async () => {
    const src = await ecrire('mem-opaque.png', await sharp({
      create: { width: 20, height: 10, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
    }).png().toBuffer());
    expect((await imageDeLaPage(await imagesToPdf([src]))).masque).toBeUndefined();
  });

  it.each([
    ['gris', (s: sharp.Sharp) => s.toColourspace('b-w').png()],
    ['16 bits', (s: sharp.Sharp) => s.toColourspace('rgb16').png()],
    ['palette', (s: sharp.Sharp) => s.png({ palette: true })],
    ['entrelacé', (s: sharp.Sharp) => s.png({ progressive: true })],
  ])('PNG %s : 8 bits par canal, couleur juste, dimensions de la page', async (_nom, encoder) => {
    const src = await ecrire('mem-variante.png', await encoder(sharp({
      create: { width: 31, height: 17, channels: 3, background: { r: 120, g: 120, b: 120 } },
    })).toBuffer());
    const pdf = await imagesToPdf([src]);
    const { couleurs } = await imageDeLaPage(pdf);
    expect((couleurs.dict.lookup(PDFName.of('BitsPerComponent')) as PDFNumber).asNumber()).toBe(8);
    expect(new Set(await pixelsDuFlux(couleurs))).toEqual(new Set([120]));
    const boite = (await PDFDocument.load(await readFile(pdf))).getPage(0).node.MediaBox() as PDFArray;
    expect(boite.asRectangle()).toMatchObject({ width: 31, height: 17 });
  });
});

describe('Les autres outils qui incorporent une image', () => {
  it('signer : une image de signature géante est refusée en 413 avant de lire le PDF', async () => {
    const enorme = await ecrire('mem-sign.png', pngAnnonce(11_000, 11_000));
    const pasUnPdf = await ecrire('mem-pas-un.pdf', Buffer.from('rien'));
    await expect(signPdfVisual(pasUnPdf, enorme, {})).rejects.toEqual(statut(413));
  });

  it('comparer : le cadre commun à deux pages est plafonné, pas chaque page seule', () => {
    // Une page très large et une très haute sont petites chacune (4 Mpx) ; le cadre qui les
    // contient toutes les deux ferait 544 Mpx, en trois exemplaires.
    expect(() => cadreCommun({ width: 23_333, height: 167 }, { width: 167, height: 23_333 }))
      .toThrow(statut(413) as unknown as Error);
    expect(cadreCommun({ width: 992, height: 1403 }, { width: 1403, height: 992 })).toEqual({ W: 1403, H: 1403 });
  });

  it('comparer : `comparePdfs` applique bien ce plafond', async (ctx) => {
    if (!(await isBinaryAvailable(config.ghostscript.bin))) ctx.skip();
    // 117 Mpx de cadre à 120 ppp : juste au-dessus de la limite, pour qu'une régression
    // fasse échouer ce test sans épuiser la mémoire du poste.
    const bande = async (nom: string, l: number, h: number): Promise<string> => {
      const doc = await PDFDocument.create();
      doc.addPage([l, h]);
      return ecrire(nom, Buffer.from(await doc.save()));
    };
    const large = await bande('mem-large.pdf', 6500, 100);
    const haute = await bande('mem-haute.pdf', 100, 6500);
    await expect(comparePdfs(large, haute)).rejects.toEqual(statut(413));
  });

  it('RÈGLE : aucun service n’appelle `embedPng` de pdf-lib', async () => {
    // Il décode tout en mémoire, y compris chaque vue d'un PNG animé. Passer par incorporer-png.ts.
    const racine = path.resolve('src');
    const fautifs: string[] = [];
    for (const f of await readdir(racine, { recursive: true })) {
      if (f.endsWith('.ts') && /\.embedPng\(/.test(await readFile(path.join(racine, f), 'utf8'))) fautifs.push(f);
    }
    expect(fautifs).toEqual([]);
  });
});
