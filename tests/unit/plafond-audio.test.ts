import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';
import { encoder } from '../../src/services/audio/audio.service.js';
import { sans } from '../programmes.js';

/** WAV mono 8 kHz : une seconde pèse 16 ko. */
function silence(secondes: number): Buffer {
  const d = Buffer.alloc(16_000 * secondes);
  const e = Buffer.alloc(44);
  e.write('RIFF', 0); e.writeUInt32LE(36 + d.length, 4); e.write('WAVEfmt ', 8);
  e.writeUInt32LE(16, 16); e.writeUInt16LE(1, 20); e.writeUInt16LE(1, 22);
  e.writeUInt32LE(8000, 24); e.writeUInt32LE(16_000, 28); e.writeUInt16LE(2, 32); e.writeUInt16LE(16, 34);
  e.write('data', 36); e.writeUInt32LE(d.length, 40);
  return Buffer.concat([e, d]);
}

describe.skipIf(sans.ffmpeg)('plafond du résultat audio', () => {
  let entree: string;
  beforeAll(async () => {
    await ensureDirs();
    entree = outputPath('silence.wav');
    await writeFile(entree, silence(20)); // 320 ko
  });

  it('refuse au lieu de rendre un son tronqué, et ne laisse pas de fichier', async () => {
    const sortie = outputPath('long.wav');
    await expect(encoder(entree, [], sortie, 'échec', 100_000)).rejects.toMatchObject({ statusCode: 413 });
    expect(existsSync(sortie)).toBe(false);
  });

  it('n’ouvre pas les fichiers cités par une liste de lecture', async () => {
    // ffmpeg n'accepte dans une liste que certains formats, dont le MP3.
    const prive = outputPath('prive.mp3');
    await encoder(entree, [], prive, 'échec');
    const liste = outputPath('liste.m3u8');
    await writeFile(liste, `#EXTM3U\n#EXT-X-TARGETDURATION:20\n#EXTINF:20,\n${path.basename(prive)}\n#EXT-X-ENDLIST\n`);
    const sortie = outputPath('vole.wav');
    await expect(encoder(liste, [], sortie, 'échec')).rejects.toMatchObject({ statusCode: 422 });
    expect(existsSync(sortie)).toBe(false);
  });

  it('laisse passer sous le plafond', async () => {
    const sortie = outputPath('court.wav');
    await encoder(entree, [], sortie, 'échec', 1_000_000);
    expect(existsSync(sortie)).toBe(true);
  });
});
