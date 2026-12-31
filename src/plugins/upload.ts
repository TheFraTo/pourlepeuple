import fp from 'fastify-plugin';
import multipart from '@fastify/multipart';
import { config } from '../config/env.js';

/**
 * Active la gestion des uploads multipart en streaming.
 * Les fichiers ne sont PAS chargés en mémoire : ils sont consommés via
 * `request.parts()` puis écrits directement sur disque (voir utils/multipart).
 */
export default fp(
  async (app) => {
    await app.register(multipart, {
      throwFileSizeLimit: true,
      limits: {
        fileSize: config.limits.maxFileSizeBytes,
        files: config.limits.maxFiles,
        fields: 20,
        fieldSize: 1024 * 100,
      },
    });
  },
  { name: 'upload' },
);
