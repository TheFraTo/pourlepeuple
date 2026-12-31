import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, rm, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { memeImage } from '../../src/services/image/meme.service.js';
import { watermarkImage } from '../../src/services/image/watermark.service.js';
import { convertImage } from '../../src/services/image/convert.service.js';
import { rawToJpg } from '../../src/services/image/raw-to-jpg.service.js';
import { AppError } from '../../src/utils/errors.js';

/**
 * Bornes des routes /api/image/* : un texte démesuré ou une option extrême ne doit pas
 * accaparer le processeur, qui sert aussi les pages du site.
 */

let dir: string;
let png: string;
let bruit: string;
beforeAll(async () => {
  dir = await mkdtemp(path.resolve('tmp', 'lim-img-'));
  png = path.join(dir, 'src.png');
  await writeFile(png, await sharp({
    create: { width: 320, height: 240, channels: 3, background: '#4488cc' },
  }).png().toBuffer());

  // Image BRUITÉE, indispensable pour les tests de qualité : sur un aplat uni, l'encodeur
  // produit la même taille quelle que soit la qualité (mesuré : 216 o à q=100 contre 220 à
  // q=90 — l'écart n'est même pas dans le bon sens). Un tel fixture rend le test VACUELLEMENT
  // vrai : il passerait aussi bien sans le correctif.
  const px = Buffer.alloc(200 * 200 * 3);
  let graine = 123456789;
  for (let i = 0; i < px.length; i += 1) {
    graine = (graine * 1103515245 + 12345) & 0x7fffffff; // congruentiel linéaire : reproductible
    px[i] = (graine >>> 16) & 0xff;
  }
  bruit = path.join(dir, 'bruit.png');
  await writeFile(bruit, await sharp(px, { raw: { width: 200, height: 200, channels: 3 } }).png().toBuffer());
});
afterAll(async () => { await rm(dir, { recursive: true, force: true }); });

/** 100 000 caractères : ce que `fieldSize: 100 Ko` autorise aujourd'hui. */
const TEXTE_ENORME = 'A'.repeat(100_000);

describe('/meme — longueur de texte bornée', () => {
  it('accepte un texte normal', async () => {
    const r = await memeImage(png, { top: 'BONJOUR', bottom: 'AU REVOIR' });
    expect((await stat(r.path)).size).toBeGreaterThan(0);
  });

  it('accepte pile la limite (300 caractères)', async () => {
    const r = await memeImage(png, { top: 'B'.repeat(300) });
    expect((await stat(r.path)).size).toBeGreaterThan(0);
  });

  it('LE CORRECTIF : refuse un texte démesuré au lieu de geler le cœur', async () => {
    // Sans la borne, cet appel ne rend pas la main avant plusieurs MINUTES : le SVG composité
    // fait rendre 100 000 glyphes Impact avec contour par librsvg, de façon 100 % synchrone.
    await expect(memeImage(png, { top: TEXTE_ENORME })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('borne AUSSI le second champ (le bas)', async () => {
    await expect(memeImage(png, { bottom: TEXTE_ENORME })).rejects.toBeInstanceOf(AppError);
  });
});

describe('/watermark — longueur de texte bornée', () => {
  it('accepte un filigrane normal', async () => {
    const r = await watermarkImage(png, { text: 'CONFIDENTIEL' });
    expect((await stat(r.path)).size).toBeGreaterThan(0);
  });

  it('LE CORRECTIF : refuse un texte démesuré', async () => {
    await expect(watermarkImage(png, { text: TEXTE_ENORME })).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('/convert — la qualité demandée est RESPECTÉE', () => {
  /*
   * Brider la qualité en silence serait trompeur (`quality=100` rendrait du 90 en 200) et ne
   * protégerait pas la mémoire : c'est le nombre de pixels en entrée qui compte. Ce test échoue
   * si une bride cachée est ajoutée.
   */
  it('q=100 produit bien un résultat différent de q=90 (aucune bride cachée)', async () => {
    const a = await convertImage(bruit, 'webp', 90);
    const b = await convertImage(bruit, 'webp', 100);
    expect((await stat(b.path)).size).not.toBe((await stat(a.path)).size);
  });

  it('la qualité demandée reste monotone', async () => {
    const bas = await convertImage(bruit, 'webp', 40);
    const haut = await convertImage(bruit, 'webp', 90);
    expect((await stat(bas.path)).size).toBeLessThan((await stat(haut.path)).size);
  });
});

describe('/raw-to-jpg — extension obligatoire', () => {
  it('LE CORRECTIF : un fichier SANS extension est refusé avant dcraw', async () => {
    // Avant : `if (ext && !RAW_EXT.has(ext))` — une chaîne vide est falsy, donc le contrôle
    // était entièrement sauté et le fichier atteignait le binaire externe.
    await expect(rawToJpg(png, 'sansextension')).rejects.toMatchObject({ statusCode: 415 });
  });

  it('une extension non RAW reste refusée', async () => {
    await expect(rawToJpg(png, 'photo.png')).rejects.toMatchObject({ statusCode: 415 });
  });
});
