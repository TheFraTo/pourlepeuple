import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { resolve } from 'node:path';
import { writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { ensureDirs } from '../../src/utils/tmp.js';
import { readQrFromImage } from '../../src/services/qr/qr.service.js';
import { compressImage } from '../../src/services/image/compress.service.js';
import { redactImage } from '../../src/services/privacy/privacy.service.js';

// « Image-bombe » : PNG uni de 11000×11000 = 121 Mpx. Au-dessus du plafond projet
// SHARP_INPUT (100 Mpx) mais EN DESSOUS du défaut sharp (~268 Mpx) : ce test échouerait
// si un service ouvrait l'image sans appliquer SHARP_INPUT (limitInputPixels).
const BOMB_W = 11000;
const BOMB_H = 11000;

let bombPath: string;
let normalPath: string;

beforeAll(async () => {
  await ensureDirs(); // garantit config.dirs.output pour le chemin « image normale acceptée »

  bombPath = resolve('tmp', `bomb-${randomUUID()}.png`);
  const bombBuf = await sharp({
    create: { width: BOMB_W, height: BOMB_H, channels: 3, background: '#fff' },
  })
    .png()
    .toBuffer();
  await writeFile(bombPath, bombBuf);

  normalPath = resolve('tmp', `normal-${randomUUID()}.png`);
  const normalBuf = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#3366cc' },
  })
    .png()
    .toBuffer();
  await writeFile(normalPath, normalBuf);
}, 60_000);

afterAll(async () => {
  await rm(bombPath, { force: true }).catch(() => undefined);
  await rm(normalPath, { force: true }).catch(() => undefined);
});

describe('Sécurité — protection « image-bombe » (plafond SHARP_INPUT)', () => {
  it('readQrFromImage REFUSE une image > 100 Mpx (endpoint public /api/qr/read)', async () => {
    await expect(readQrFromImage(bombPath)).rejects.toThrow();
  });

  it('compressImage REFUSE une image > 100 Mpx', async () => {
    await expect(compressImage(bombPath)).rejects.toThrow();
  });

  it('redactImage REFUSE une image > 100 Mpx', async () => {
    await expect(redactImage(bombPath, '[{"x":0,"y":0,"w":10,"h":10}]')).rejects.toThrow();
  });

  it('compressImage ACCEPTE une image normale (64×64) et produit un fichier', async () => {
    const res = await compressImage(normalPath);
    expect(res.path).toBeTruthy();
    const meta = await sharp(res.path).metadata();
    expect(meta.width).toBe(64);
    expect(meta.height).toBe(64);
    await rm(res.path, { force: true }).catch(() => undefined);
  });
});
