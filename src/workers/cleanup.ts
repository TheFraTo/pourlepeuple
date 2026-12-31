import cron from 'node-cron';
import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config/env.js';
import { purgeOlderThan } from '../utils/tmp.js';

/** Purge immédiate des fichiers expirés (uploads + sorties). Renvoie le total supprimé. */
export async function runCleanupOnce(log?: FastifyBaseLogger): Promise<number> {
  const [uploads, outputs] = await Promise.all([
    purgeOlderThan(config.dirs.upload, config.cleanup.retentionMs),
    purgeOlderThan(config.dirs.output, config.cleanup.retentionMs),
  ]);
  const total = uploads + outputs;
  if (total > 0) {
    log?.info({ uploads, outputs }, `🧹 Nettoyage : ${total} fichier(s) temporaire(s) purgé(s)`);
  }
  return total;
}

/** Démarre le worker périodique de purge. Renvoie la tâche planifiée (pour l'arrêt propre). */
export function startCleanupWorker(log: FastifyBaseLogger): ReturnType<typeof cron.schedule> {
  if (!cron.validate(config.cleanup.cron)) {
    log.warn(`CLEANUP_CRON invalide ("${config.cleanup.cron}") — purge périodique désactivée.`);
    return cron.schedule('*/10 * * * *', () => undefined, { scheduled: false });
  }

  const task = cron.schedule(config.cleanup.cron, () => {
    void runCleanupOnce(log);
  });

  log.info(
    `🧹 Worker de nettoyage actif (cron: "${config.cleanup.cron}", rétention: ${config.cleanup.retentionMinutes} min)`,
  );
  return task;
}
