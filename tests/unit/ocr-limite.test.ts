import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';

/**
 * Tesseract décode l'image entière : un fichier de quelques centaines d'octets peut annoncer
 * des milliards de pixels. Le refus doit venir de l'en-tête, avant de lancer le programme.
 *
 * `run` est remplacé : seul compte le fait que Tesseract soit lancé ou non.
 */
const run = vi.hoisted(() => vi.fn(async () => { throw new Error('tesseract lancé'); }));
vi.mock('../../src/utils/exec.js', () => ({ run, isBinaryAvailable: async () => true }));
const { ocrToPdf } = await import('../../src/services/pdf/ocr.service.js');

/** PNG qui annonce des dimensions sans porter les pixels. */
function pngAnnonce(l: number, h: number): Buffer {
  const bloc = (type: string, d: Buffer): Buffer => {
    const corps = Buffer.concat([Buffer.from(type, 'latin1'), d]);
    const b = Buffer.alloc(corps.length + 8);
    b.writeUInt32BE(d.length, 0);
    corps.copy(b, 4);
    b.writeUInt32BE(zlib.crc32(corps), corps.length + 4);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), bloc('IHDR', ihdr),
    bloc('IDAT', zlib.deflateSync(Buffer.alloc(16))), bloc('IEND', Buffer.alloc(0)),
  ]);
}

function bmpAnnonce(l: number, h: number): Buffer {
  const b = Buffer.alloc(54);
  b.write('BM', 0, 'latin1');
  b.writeUInt32LE(40, 14);
  b.writeInt32LE(l, 18);
  b.writeInt32LE(h, 22);
  return b;
}

async function ocr(nom: string, octets: Buffer): Promise<string> {
  const chemin = outputPath(nom);
  await writeFile(chemin, octets);
  return ocrToPdf(chemin, 'image/png');
}

beforeAll(ensureDirs);
beforeEach(() => { run.mockClear(); });

/** TIFF dont chaque page annonce ses dimensions, sans contenir de pixels. */
function tiffAnnonce(pages: [number, number][]): Buffer {
  const taille = 2 + 9 * 12 + 4;
  const b = Buffer.alloc(108 + pages.length * taille);
  b.write('II', 0); b.writeUInt16LE(42, 2); b.writeUInt32LE(108, 4);
  pages.forEach(([l, h], n) => {
    const debut = 108 + n * taille;
    const champs = [[256, 4, l], [257, 4, h], [258, 3, 8], [259, 3, 1], [262, 3, 1], [273, 4, 8], [277, 3, 1], [278, 4, h], [279, 4, 100]];
    b.writeUInt16LE(champs.length, debut);
    champs.forEach(([id, type, v], i) => {
      const p = debut + 2 + i * 12;
      b.writeUInt16LE(id!, p); b.writeUInt16LE(type!, p + 2); b.writeUInt32LE(1, p + 4); b.writeUInt32LE(v!, p + 8);
    });
    b.writeUInt32LE(n + 1 < pages.length ? debut + taille : 0, debut + taille - 4);
  });
  return b;
}

describe('OCR — plafond de pixels', () => {
  it.each([
    ['PNG', pngAnnonce(20_000, 20_000)],
    ['BMP', bmpAnnonce(20_000, 20_000)],
    // Une hauteur négative est permise : elle dit que les lignes vont de haut en bas.
    ['BMP inversé', bmpAnnonce(20_000, -20_000)],
  ])('refuse un %s de 400 Mpx sans lancer Tesseract', async (_nom, octets) => {
    await expect(ocr('ocr-geant.png', octets)).rejects.toMatchObject({ statusCode: 413 });
    expect(run).not.toHaveBeenCalled();
  });

  it('refuse un SVG, que Tesseract lirait comme une liste de fichiers', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>';
    await expect(ocr('ocr.svg', Buffer.from(svg))).rejects.toMatchObject({ statusCode: 415 });
    expect(run).not.toHaveBeenCalled();
  });

  it('refuse une image illisible sans lancer Tesseract', async () => {
    await expect(ocr('ocr-faux.png', Buffer.from('pas une image'))).rejects.toMatchObject({ statusCode: 415 });
    expect(run).not.toHaveBeenCalled();
  });

  it('laisse passer une image normale', async () => {
    const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#fff' } }).png().toBuffer();
    await expect(ocr('ocr-normal.png', png)).rejects.toThrow('tesseract lancé');
    await expect(ocr('ocr-normal.bmp', bmpAnnonce(800, 600))).rejects.toThrow('tesseract lancé');
    await expect(ocr('ocr-normal.tiff', tiffAnnonce([[800, 600], [600, 800]]))).rejects.toThrow('tesseract lancé');
  });

  it('refuse un TIFF dont seule la deuxième page est géante', async () => {
    await expect(ocr('ocr-pages.tiff', tiffAnnonce([[10, 10], [20_000, 20_000]]))).rejects.toMatchObject({ statusCode: 413 });
    expect(run).not.toHaveBeenCalled();
  });

  it('refuse un TIFF de plus de 100 pages', async () => {
    await expect(ocr('ocr-101.tiff', tiffAnnonce(Array.from({ length: 101 }, () => [10, 10])))).rejects.toMatchObject({ statusCode: 413 });
    expect(run).not.toHaveBeenCalled();
  });
});
