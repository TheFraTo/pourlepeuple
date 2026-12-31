import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { config } from '../../config/env.js';
import { isBinaryAvailable } from '../../utils/exec.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';

const execFileAsync = promisify(execFile);

/** Renvoie le binaire qpdf ou lève une 503 explicite s'il est absent. */
export async function ensureQpdf(): Promise<string> {
  const bin = config.qpdf.bin;
  if (!(await isBinaryAvailable(bin))) {
    throw new AppError(
      `qpdf introuvable ("${bin}"). Installez-le (apt install qpdf) ou ajustez QPDF_BIN dans le .env.`,
      503,
    );
  }
  return bin;
}

/**
 * Exécute qpdf en tolérant le code de sortie 3 (succès AVEC avertissements).
 * execFile (pas de shell) : aucun risque d'injection même avec un mot de passe étrange.
 */
export async function runQpdf(bin: string, args: string[]): Promise<void> {
  try {
    // Encadré par la file lourde (2 créneaux) comme tous les autres binaires : protège la mémoire du serveur.
    await runHeavy(() =>
      execFileAsync(bin, args, { timeout: 120_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }),
    );
  } catch (err) {
    if ((err as { code?: number }).code === 3) return; // warnings → on accepte
    throw err;
  }
}
