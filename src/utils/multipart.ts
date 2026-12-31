import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { FastifyRequest } from 'fastify';
import '@fastify/multipart'; // augmente FastifyRequest avec parts()/files()
import { uploadPath, safeUnlink } from './tmp.js';
import { AppError } from './errors.js';

export interface SavedFile {
  fieldname: string;
  originalName: string;
  mimetype: string;
  path: string;
}

export interface MultipartResult {
  files: SavedFile[];
  fields: Record<string, string>;
}

/**
 * Draine une requête multipart : écrit chaque fichier en streaming vers
 * UPLOAD_DIR (nom généré serveur) et collecte les champs scalaires.
 * En cas d'erreur en cours de route, les fichiers déjà écrits sont nettoyés.
 */
export async function readMultipart(req: FastifyRequest): Promise<MultipartResult> {
  if (!req.isMultipart()) {
    throw new AppError('Requête invalide : multipart/form-data attendu.', 415);
  }

  const files: SavedFile[] = [];
  const fields: Record<string, string> = {};
  // Chemins réellement créés sur disque. Indispensable : `files` n'est alimenté qu'APRÈS
  // résolution de la pipeline, donc un échec en cours d'écriture (client qui se déconnecte,
  // multipart tronqué) laisserait sinon le fichier partiel orphelin jusqu'au cron.
  const written: string[] = [];

  try {
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        const dest = uploadPath(part.filename || 'upload');
        written.push(dest);
        await pipeline(part.file, createWriteStream(dest));

        if (part.file.truncated) {
          await safeUnlink(dest);
          throw new AppError('Fichier trop volumineux.', 413);
        }

        files.push({
          fieldname: part.fieldname,
          originalName: part.filename || 'upload',
          mimetype: part.mimetype,
          path: dest,
        });
      } else {
        fields[part.fieldname] = String(part.value ?? '');
      }
    }
  } catch (err) {
    await safeUnlink(...written);
    throw err;
  }

  return { files, fields };
}

/**
 * Variante pour les routes qui n'attendent AUCUN fichier (génération de QR, de code-barres,
 * de mots de passe, capture d'une URL…).
 *
 * `readMultipart` écrit sur disque TOUTE partie de type fichier, quel que soit l'endpoint :
 * un handler qui ne déstructure que `fields` laissait donc l'octet envoyé traîner jusqu'au
 * passage du nettoyeur (30 min au plus), y compris sur les réponses d'erreur. En passant par cette
 * fonction, l'oubli devient structurellement impossible.
 */
export async function readFieldsOnly(req: FastifyRequest): Promise<Record<string, string>> {
  const { files, fields } = await readMultipart(req);
  await safeUnlink(...files.map((f) => f.path));
  return fields;
}
