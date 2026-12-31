import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config/env.js';

/** Crée les dossiers temporaires si absents (idempotent). */
export async function ensureDirs(): Promise<void> {
  await Promise.all([
    fs.mkdir(config.dirs.tmp, { recursive: true }),
    fs.mkdir(config.dirs.upload, { recursive: true }),
    fs.mkdir(config.dirs.output, { recursive: true }),
  ]);
}

/** Assainit un nom de fichier client : empêche tout path traversal. */
export function sanitizeBaseName(name: string): string {
  const base = path.basename(name);
  const cleaned = base.replace(/[^\w.\- ]+/g, '_').trim();
  return (cleaned || 'file').slice(0, 180);
}

/**
 * Chemin de destination unique pour un upload.
 *
 * Seule l'extension du nom d'origine est gardée : ce chemin apparaît dans les messages d'erreur
 * des programmes, donc dans les journaux, et un nom de fichier dit souvent de qui il s'agit.
 */
export function uploadPath(originalName: string): string {
  const ext = /\.[a-z0-9]{1,10}$/i.exec(originalName)?.[0].toLowerCase() ?? '';
  return path.join(config.dirs.upload, `${randomUUID()}${ext}`);
}

/** Chemin de destination unique pour un fichier de sortie. */
export function outputPath(suffix: string): string {
  return path.join(config.dirs.output, `${randomUUID()}__${sanitizeBaseName(suffix)}`);
}

/** Supprime des fichiers en best-effort (n'échoue jamais). */
export async function safeUnlink(...files: Array<string | undefined>): Promise<void> {
  await Promise.all(
    files
      .filter((f): f is string => Boolean(f))
      .map((f) => fs.rm(f, { force: true }).catch(() => undefined)),
  );
}

/** Donne à `faire` un chemin de sortie, puis le rend. En cas d'échec, efface ce qui y a été écrit. */
export async function produireFichier(suffix: string, faire: (sortie: string) => Promise<unknown>): Promise<string> {
  const sortie = outputPath(suffix);
  try {
    await faire(sortie);
    return sortie;
  } catch (err) {
    await safeUnlink(sortie);
    throw err;
  }
}

/** Prête un dossier à `faire`, puis l'efface avec tout son contenu, en cas de succès comme d'échec. */
export async function dossierJetable<T>(prefixe: string, faire: (dossier: string) => Promise<T>): Promise<T> {
  const dossier = await fs.mkdtemp(path.join(config.dirs.output, prefixe));
  try {
    return await faire(dossier);
  } finally {
    // Sous Windows, un processus tué garde parfois ses fichiers ouverts un instant.
    await fs.rm(dossier, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
  }
}

/** Purge les entrées d'un dossier plus vieilles que `maxAgeMs`. Renvoie le nombre supprimé. */
export async function purgeOlderThan(dir: string, maxAgeMs: number): Promise<number> {
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return 0;
  }

  const now = Date.now();
  let removed = 0;

  await Promise.all(
    entries.map(async (entry) => {
      if (entry === '.gitkeep') return;
      const full = path.join(dir, entry);
      try {
        const stat = await fs.stat(full);
        if (now - stat.mtimeMs > maxAgeMs) {
          await fs.rm(full, { recursive: true, force: true });
          removed += 1;
        }
      } catch {
        // entrée déjà supprimée ou inaccessible → ignorer
      }
    }),
  );

  return removed;
}
