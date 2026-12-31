import { run } from '../../utils/exec.js';
import { produireFichier } from '../../utils/tmp.js';
import { ensureGhostscript } from './ghostscript.js';
import { verifierPdfExploitable, verifierPagesConservees } from './apart.js';

/** Convertit un PDF au format PDF/A-2 (archivage ISO) via Ghostscript. Best-effort. */
export async function toPdfA(inputPath: string): Promise<string> {
  // Ghostscript ne sait pas refuser proprement : il sort en code 0 sur un PDF protege.
  await verifierPdfExploitable(inputPath);
  const gs = await ensureGhostscript();
  return produireFichier('pdfa.pdf', async (out) => {
    await run(gs, [
      '-dPDFA=2',
      '-dBATCH', '-dNOPAUSE', '-dQUIET', '-dSAFER', '-dNOOUTERSAVE',
      '-sColorConversionStrategy=UseDeviceIndependentColor',
      '-sDEVICE=pdfwrite',
      '-dPDFACompatibilityPolicy=1',
      `-sOutputFile=${out}`,
      inputPath,
    ], { timeoutMs: 180_000 });

    // Un archivage vide est le pire cas imaginable : il ne se decouvre que des annees
    // plus tard, quand l'original n'existe plus.
    await verifierPagesConservees(inputPath, out);
  });
}
