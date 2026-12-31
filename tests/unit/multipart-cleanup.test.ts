import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import fs from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { FastifyRequest } from 'fastify';

/**
 * Non-régression de la fuite disque sur upload interrompu.
 *
 * `readMultipart` écrit chaque fichier en streaming, mais ne l'ajoutait à `files`
 * qu'APRÈS résolution de la pipeline : si le flux échouait en cours d'écriture
 * (client qui ferme l'onglet, multipart tronqué), le fichier partiel — jusqu'à 100 Mo —
 * n'était référencé nulle part et survivait jusqu'au cron (~40 min).
 *
 * Dossier d'upload isolé via UPLOAD_DIR, positionné AVANT le chargement de la config.
 */
const UPLOAD_DIR = vi.hoisted(() => {
  const dir = `${process.cwd().replace(/\\/g, '/')}/tmp/_test-multipart-cleanup`;
  process.env.UPLOAD_DIR = dir;
  return dir;
});

import { readMultipart } from '../../src/utils/multipart.js';

interface FakePart {
  type: 'file' | 'field';
  fieldname: string;
  file?: Readable;
  filename?: string;
  mimetype?: string;
  value?: string;
}

/** Requête multipart simulée : on contrôle exactement le comportement de chaque flux. */
function fakeRequest(parts: FakePart[]): FastifyRequest {
  return {
    isMultipart: () => true,
    parts: async function* () {
      for (const p of parts) yield p;
    },
  } as unknown as FastifyRequest;
}

/** Flux qui émet un bloc de données puis casse — simule une déconnexion client. */
function brokenStream(): Readable {
  let sent = false;
  return new Readable({
    read() {
      if (!sent) {
        sent = true;
        this.push(Buffer.alloc(64 * 1024, 7));
      } else {
        this.destroy(new Error('ERR_STREAM_PREMATURE_CLOSE'));
      }
    },
  });
}

function okStream(bytes = 2048): Readable {
  return Readable.from([Buffer.alloc(bytes, 3)]);
}

const filePart = (fieldname: string, file: Readable, filename: string): FakePart => ({
  type: 'file',
  fieldname,
  file,
  filename,
  mimetype: 'application/octet-stream',
});

async function listUploads(): Promise<string[]> {
  try {
    return (await fs.readdir(UPLOAD_DIR)).filter((f) => f !== '.gitkeep');
  } catch {
    return [];
  }
}

beforeAll(() => fs.mkdir(UPLOAD_DIR, { recursive: true }).then(() => undefined));
beforeEach(() => fs.rm(UPLOAD_DIR, { recursive: true, force: true }).then(() => fs.mkdir(UPLOAD_DIR, { recursive: true })).then(() => undefined));
afterAll(() => fs.rm(UPLOAD_DIR, { recursive: true, force: true }));

describe('readMultipart — nettoyage des fichiers en cas d’échec', () => {
  it('cas nominal : le fichier est bien écrit et conservé (le harnais écrit vraiment)', async () => {
    const res = await readMultipart(fakeRequest([filePart('f', okStream(), 'ok.bin')]));
    expect(res.files).toHaveLength(1);
    await expect(fs.stat(res.files[0]!.path)).resolves.toBeTruthy();
    expect(await listUploads()).toHaveLength(1);
  });

  it('LE CORRECTIF : un flux qui casse en cours d’écriture ne laisse AUCUN fichier partiel', async () => {
    await expect(readMultipart(fakeRequest([filePart('f', brokenStream(), 'partiel.bin')]))).rejects.toThrow();
    expect(await listUploads()).toEqual([]);
  });

  it('nettoie AUSSI les fichiers déjà terminés quand une partie ultérieure casse', async () => {
    const parts = [
      filePart('a', okStream(), 'premier.bin'),
      filePart('b', brokenStream(), 'second-casse.bin'),
    ];
    await expect(readMultipart(fakeRequest(parts))).rejects.toThrow();
    expect(await listUploads()).toEqual([]);
  });

  it('les champs scalaires restent collectés normalement', async () => {
    const res = await readMultipart(
      fakeRequest([
        { type: 'field', fieldname: 'qualite', value: '80' },
        filePart('f', okStream(), 'ok.bin'),
      ]),
    );
    expect(res.fields.qualite).toBe('80');
    expect(res.files).toHaveLength(1);
  });
});
