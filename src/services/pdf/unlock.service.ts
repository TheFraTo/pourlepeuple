import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { ensureQpdf, runQpdf } from './qpdf.js';

/** Retire le chiffrement d'un PDF (mot de passe requis si défini) via qpdf. */
export async function unlockPdf(inputPath: string, password?: string): Promise<string> {
  const bin = await ensureQpdf();
  const out = outputPath('deverrouille.pdf');

  const args = ['--decrypt'];
  if (password) {
    // Borne de longueur (cohérent avec protect) : un mot de passe PDF n'excède jamais 127 octets
    // utiles ; on plafonne à 256 pour rejeter une entrée abusive avant de la passer à qpdf.
    if (password.length > 256) throw new AppError('Mot de passe trop long (256 caractères maximum).', 400);
    args.push(`--password=${password}`);
  }
  args.push('--', inputPath, out);

  try {
    await runQpdf(bin, args);
  } catch {
    throw new AppError('Mot de passe incorrect, ou ce PDF n’est pas protégé.', 400);
  }
  return out;
}
