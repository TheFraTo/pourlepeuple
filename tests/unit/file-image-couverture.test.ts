import { describe, it, expect, beforeAll } from 'vitest';
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { runHeavy, heavyStats } from '../../src/utils/concurrency.js';
import { outputPath } from '../../src/utils/tmp.js';
import { compressImage } from '../../src/services/image/compress.service.js';
import { convertImage } from '../../src/services/image/convert.service.js';
import { cropImage } from '../../src/services/image/crop.service.js';
import { optimizeImage } from '../../src/services/image/misc.service.js';
import { resizeImage } from '../../src/services/image/resize.service.js';
import { rotateImage } from '../../src/services/image/rotate.service.js';
import { watermarkImage } from '../../src/services/image/watermark.service.js';
import { memeImage } from '../../src/services/image/meme.service.js';
import { pixelateImage, blurRegionImage } from '../../src/services/image/effects.service.js';
import { roundedCornersImage } from '../../src/services/image/geometry.service.js';
import { paletteColors, histogramDataUri, lqipText } from '../../src/services/image/analyze.service.js';
import { faviconZip, appIconsZip, socialCropsZip } from '../../src/services/image/derive.service.js';
import { contactSheet, spriteSheet } from '../../src/services/image/montage.service.js';
import { imagesToGif } from '../../src/services/image/to-gif.service.js';
import { redactImage } from '../../src/services/privacy/privacy.service.js';
import { readQrFromImage } from '../../src/services/qr/qr.service.js';

/**
 * CHAQUE service qui décode ou encode une image doit attendre son tour.
 *
 * La file lourde borne à deux les traitements simultanés, et c'est SUR CETTE BORNE que le
 * budget mémoire du serveur est calculé. Or dix-neuf services la contournaient : la
 * protection qu'on croyait avoir n'existait tout simplement pas pour eux.
 *
 * Le piège que ce test existe pour attraper est plus fin qu'un simple oubli : cinq services
 * PASSAIENT déjà une vérification naïve tout en contournant la file pour l'essentiel de leur
 * coût — ils décodaient l'image entière dehors, puis prenaient un créneau pour un ré-encodage
 * bien plus modeste. Le cher dehors, le bon marché dedans.
 *
 * MÉTHODE : on sature la file, on lance le service, et l'on exige que sa résolution soit
 * POSTÉRIEURE à la libération. Pas de seuil de temps — un seuil peut passer par hasard sous
 * charge, et les fichiers de test tournent en parallèle.
 *
 * RÈGLE DE MAINTENANCE : tout service qui décode ou encode une image figure dans cette table.
 * En ajouter un sans l'inscrire ici, c'est rouvrir le trou sans que rien ne le signale.
 */

const image = () => sharp({
  create: { width: 160, height: 120, channels: 3, background: { r: 10, g: 120, b: 200 } },
});

let src = '';
let src2 = '';

beforeAll(async () => {
  src = outputPath('couverture-a.png');
  src2 = outputPath('couverture-b.png');
  const png = await image().png().toBuffer();
  await writeFile(src, png);
  await writeFile(src2, png);
});

/** Occupe tous les créneaux ; rend la fonction qui les libère. */
async function saturer(): Promise<() => void> {
  const max = heavyStats().max;
  let ouvrir!: () => void;
  const barriere = new Promise<void>((r) => { ouvrir = r; });
  const pris: Array<Promise<unknown>> = [];
  for (let i = 0; i < max; i += 1) pris.push(runHeavy(() => barriere));
  // On attend que la file soit réellement pleine, sinon le service testé pourrait
  // se glisser dans un créneau encore libre et le test ne prouverait rien.
  while (heavyStats().active < max) await new Promise((r) => setTimeout(r, 5));
  return () => { ouvrir(); void Promise.all(pris); };
}

const CAS: Array<[string, () => Promise<unknown>]> = [
  ['compress', () => compressImage(src, 70)],
  ['convert', () => convertImage(src, 'jpg', 80)],
  ['crop', () => cropImage(src, { left: 0, top: 0, width: 40, height: 40 })],
  ['optimize', () => optimizeImage(src)],
  ['resize', () => resizeImage(src, { width: 60 })],
  ['rotate', () => rotateImage(src, 90)],
  ['watermark', () => watermarkImage(src, { text: 'x' })],
  ['meme', () => memeImage(src, { top: 'a', bottom: 'b' })],
  ['pixelate', () => pixelateImage(src, 8)],
  ['flou-zone', () => blurRegionImage(src, { x: 0, y: 0, w: 20, h: 20 })],
  ['coins-arrondis', () => roundedCornersImage(src, 8)],
  ['palette', () => paletteColors(src)],
  ['histogramme', () => histogramDataUri(src)],
  ['lqip', () => lqipText(src)],
  ['favicon', () => faviconZip(src)],
  ['app-icons', () => appIconsZip(src)],
  ['social-crops', () => socialCropsZip(src)],
  ['planche-contact', () => contactSheet([src, src2])],
  ['sprite', () => spriteSheet([src, src2])],
  ['gif', () => imagesToGif([src, src2], {})],
  ['caviardage', () => redactImage(src, '[{"x":0,"y":0,"w":20,"h":20}]')],
  ['lecture-qr', () => readQrFromImage(src)],
];

describe('couverture de la file lourde — aucun service ne passe devant', () => {
  it.each(CAS)('%s attend son tour', async (nom, lancer) => {
    const relacher = await saturer();

    let libereA = 0;
    let finiA = 0;
    const travail = lancer().then(
      (v) => { finiA = Date.now(); return v; },
      (e) => { finiA = Date.now(); return e as Error; },
    );

    // Laisser au service le temps de faire tout ce qu'il peut faire HORS file. S'il en
    // sortait sans jamais demander de créneau, il aurait terminé avant qu'on relâche.
    await new Promise((r) => setTimeout(r, 250));
    libereA = Date.now();
    relacher();

    const r = await travail;
    // Une erreur est une valeur comme une autre pour `.then` : sans ce contrôle, un service
    // qui échoue immédiatement passerait pour un service qui a patienté.
    expect(r, `${nom} a échoué au lieu d’attendre`).not.toBeInstanceOf(Error);
    // La preuve est un ORDRE, pas une durée : le service ne s'est pas résolu avant qu'on
    // lui rende une place.
    expect(finiA, `${nom} a terminé sans jamais entrer dans la file`).toBeGreaterThanOrEqual(libereA);

    // Et la file se vide : un créneau non relâché bloquerait tout le site.
    while (heavyStats().active > 0) await new Promise((r) => setTimeout(r, 5));
    expect(heavyStats().queued).toBe(0);
  }, 30_000);
});
