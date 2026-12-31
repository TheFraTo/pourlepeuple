import { buildApp } from './app.js';
import { config } from './config/env.js';
import { ensureDirs } from './utils/tmp.js';
import { etatIsolation } from './utils/isolation.js';
import { startCleanupWorker, runCleanupOnce } from './workers/cleanup.js';
import { closeBrowser } from './services/web/browser.js';
import { loadMetrics, startMetricsFlush, stopMetricsFlush, flushMetrics } from './services/metrics/metrics.service.js';
import { loadReports } from './services/reports/reports.service.js';
import { pruneSessions } from './services/admin/auth.service.js';

async function main(): Promise<void> {
  await ensureDirs();
  await loadMetrics(); // recharge les compteurs persistés
  await loadReports(); // recharge les signalements utilisateurs persistés

  const app = await buildApp();

  // L'isolation des convertisseurs (pandoc, LibreOffice) se détecte au premier usage. On la
  // sonde tout de suite et on l'annonce : un repli silencieux laisserait pandoc sous
  // `--sandbox`, donc trois outils Markdown en échec, sans que personne n'en connaisse la
  // raison — et laisserait LibreOffice suivre les références externes des documents déposés.
  const isolation = await etatIsolation();
  if (isolation.bwrap && isolation.bureautique) app.log.info(isolation.message);
  else app.log.warn(isolation.message);

  // Purge au démarrage + worker périodique
  await runCleanupOnce(app.log);
  const cleanupTask = startCleanupWorker(app.log);

  // Métriques : flush JSON périodique + purge des sessions admin expirées.
  startMetricsFlush();
  const sessionSweep = setInterval(() => pruneSessions(), 10 * 60 * 1000);
  if (typeof sessionSweep.unref === 'function') sessionSweep.unref();

  // Arrêt propre. `exitCode` permet à uncaughtException de sortir en non-nul (1)
  // tout en conservant le comportement nominal (0) pour les signaux.
  const shutdown = async (signal: string, exitCode = 0): Promise<void> => {
    app.log.info(`Signal ${signal} reçu — arrêt en cours...`);
    cleanupTask.stop();
    clearInterval(sessionSweep);
    stopMetricsFlush();
    await flushMetrics().catch(() => {});
    await closeBrowser();
    await app.close();
    process.exit(exitCode);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  // Résilience process : on journalise tout rejet/exception non géré.
  // Pour une exception non capturée (état potentiellement corrompu) on tente
  // un arrêt propre puis on sort en code non nul (PM2 redémarrera le process).
  process.on('unhandledRejection', (err) => {
    app.log.error({ err }, 'unhandledRejection');
  });
  process.on('uncaughtException', (err) => {
    app.log.error({ err }, 'uncaughtException');
    // Arrêt gracieux best-effort puis sortie non nulle ; garde-fou si l'arrêt
    // se bloque, on force la sortie au bout de kill_timeout (~8 s côté PM2).
    const guard = setTimeout(() => process.exit(1), 8000);
    if (typeof guard.unref === 'function') guard.unref();
    void shutdown('uncaughtException', 1).catch(() => process.exit(1));
  });

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void main();
