import { config } from '../../config/env.js';
import { isBinaryAvailable } from '../../utils/exec.js';
import { AppError } from '../../utils/errors.js';

/** Renvoie le binaire Ghostscript ou lève une 503 explicite s'il est absent. */
export async function ensureGhostscript(): Promise<string> {
  const gs = config.ghostscript.bin;
  if (!(await isBinaryAvailable(gs))) {
    throw new AppError(
      `Ghostscript introuvable ("${gs}"). Installez-le (apt install ghostscript) ` +
        'ou ajustez GHOSTSCRIPT_BIN dans le .env (gswin64c sous Windows).',
      503,
    );
  }
  return gs;
}
