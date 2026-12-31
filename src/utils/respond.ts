import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { FastifyReply } from 'fastify';
import { safeUnlink } from './tmp.js';

/**
 * Renvoie un fichier en flux (téléchargement) puis purge le fichier de sortie
 * (et tout fichier additionnel) dès que la réponse est terminée/fermée.
 */
export async function sendFileAndCleanup(
  reply: FastifyReply,
  filePath: string,
  downloadName: string,
  contentType: string,
  cleanupExtra: string[] = [],
): Promise<FastifyReply> {
  const { size } = await stat(filePath);

  reply
    .header('Content-Type', contentType)
    .header('Content-Length', size)
    .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`)
    .header('Cache-Control', 'no-store');

  const stream = createReadStream(filePath);
  const cleanup = (): void => {
    void safeUnlink(filePath, ...cleanupExtra);
  };

  reply.raw.once('close', cleanup);
  stream.once('error', cleanup);

  return reply.send(stream);
}
