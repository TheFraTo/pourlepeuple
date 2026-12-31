import { run } from '../../utils/exec.js';
import { produireFichier } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { ensureGhostscript } from './ghostscript.js';
import { refuserSiProtege, verifierPagesConservees } from './apart.js';

/** Reconstruit un PDF endommagé en le ré-écrivant via Ghostscript pdfwrite. */
export async function repairPdf(inputPath: string): Promise<string> {
  // « Reparer » doit accepter un PDF ABIME — c'est sa raison d'etre. On ne verifie donc
  // QUE le chiffrement, sur lequel Ghostscript ne sait pas echouer proprement, et on
  // laisse passer tout le reste.
  await refuserSiProtege(inputPath);
  const gs = await ensureGhostscript();
  return produireFichier('repare.pdf', async (out) => {
    // Ghostscript rend un code non nul sur un fichier qui n'est pas un PDF du tout — une image
    // renommée en .pdf, l'erreur d'utilisateur la plus courante. Sans ce filet, l'échec remonte
    // en erreur générique et le visiteur lit « Erreur interne du serveur » : il croit le site
    // cassé et s'en va, alors que c'est SON fichier qui n'est pas un PDF.
    //
    // Le message ne promet rien d'autre que ce qu'il sait : « Réparer » accepte un PDF abîmé,
    // pas un fichier d'un autre type.
    try {
      await run(gs, [
        '-sDEVICE=pdfwrite',
        '-dPDFSETTINGS=/default',
        '-dNOPAUSE', '-dQUIET', '-dBATCH', '-dSAFER',
        `-sOutputFile=${out}`,
        inputPath,
      ], { timeoutMs: 180_000 });
    } catch {
      throw new AppError(
        'Ce fichier ne peut pas être réparé : son contenu n’est pas celui d’un PDF. '
        + 'Vérifiez qu’il ne s’agit pas d’une image ou d’un document d’un autre type renommé en « .pdf ».',
        422,
      );
    }

    // Ghostscript sort en code 0 en ecrivant une souche d'une page vide quand il ne sait
    // pas lire le fichier. Ici plus qu'ailleurs le controle est vital : le visiteur arrive
    // avec un document deja abime et repartait avec une page blanche presentee comme une
    // reussite. S'il avait supprime l'original, il perdait tout.
    await verifierPagesConservees(inputPath, out,
      'Ce document est au-dela de ce que la reconstruction automatique sait retrouver.');
  });
}
