import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { ensureQpdf, runQpdf } from './qpdf.js';

/** Chiffre un PDF avec un mot de passe (AES 256 bits) via qpdf. */
export async function protectPdf(inputPath: string, password: string): Promise<string> {
  const pw = (password ?? '').trim();
  if (!pw) throw new AppError('Mot de passe requis.', 400);
  if (pw.length > 256) throw new AppError('Mot de passe trop long (max 256).', 400);

  const bin = await ensureQpdf();
  const out = outputPath('protege.pdf');

  try {
    // --encrypt <user-pw> <owner-pw> 256 -- input output
    await runQpdf(bin, ['--encrypt', pw, pw, '256', '--', inputPath, out]);
  } catch {
    throw new AppError('Impossible de chiffrer ce PDF (déjà protégé ou invalide ?).', 422);
  }
  return out;
}
