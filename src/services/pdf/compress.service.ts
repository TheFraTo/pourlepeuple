import { copyFile, stat } from 'node:fs/promises';
import { config } from '../../config/env.js';
import { run, isBinaryAvailable } from '../../utils/exec.js';
import { produireFichier } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { verifierPdfExploitable, verifierPagesConservees } from './apart.js';

const PROFILES = new Set(['screen', 'ebook', 'printer', 'prepress']);

/**
 * Compresse un PDF via Ghostscript (recompression des flux image + nettoyage).
 * `profile` ∈ {screen, ebook, printer, prepress}. Renvoie le chemin de sortie.
 */
export async function compressPdf(inputPath: string, profile = 'ebook'): Promise<string> {
  if (!PROFILES.has(profile)) {
    throw new AppError(`Profil inconnu : "${profile}" (screen|ebook|printer|prepress).`, 400);
  }

  const gs = config.ghostscript.bin;
  if (!(await isBinaryAvailable(gs))) {
    throw new AppError(
      `Ghostscript introuvable ("${gs}"). Installez-le (apt install ghostscript) ` +
        'ou ajustez GHOSTSCRIPT_BIN dans le .env (gswin64c sous Windows).',
      503,
    );
  }

  // Ghostscript ne sait pas refuser un PDF protege : il affiche « No pages will be
  // processed » et SORT EN CODE 0, en ecrivant une souche d'une page vide. Mesure :
  // 3 pages entraient, 1 page vide sortait, en 200, sans un mot — perte de
  // donnees silencieuse si le visiteur avait supprime son original.
  await verifierPdfExploitable(inputPath);

  return produireFichier('compresse.pdf', async (out) => {
    // execFile (pas de shell) + -dSAFER : aucun risque d'injection ni d'accès disque non sollicité.
    await run(
      gs,
      [
        '-sDEVICE=pdfwrite',
        '-dCompatibilityLevel=1.5',
        `-dPDFSETTINGS=/${profile}`,
        '-dNOPAUSE',
        '-dQUIET',
        '-dBATCH',
        '-dSAFER',
        '-dDetectDuplicateImages=true',
        '-dCompressFonts=true',
        `-sOutputFile=${out}`,
        inputPath,
      ],
      { timeoutMs: 180_000 },
    );

    // Ghostscript sort en code 0 meme quand il n'a rien pu traiter : c'est le controle de
    // SORTIE, et non celui d'entree, qui rattrape une table de references detruite.
    await verifierPagesConservees(inputPath, out);

    /**
     * Un outil nommé « Compresser » ne doit JAMAIS rendre un fichier plus lourd.
     *
     * Ghostscript ne compresse pas : il RÉÉCRIT le document. Sur un PDF déjà léger — un
     * document texte, un formulaire, un fichier produit par un générateur — il incorpore des
     * sous-ensembles de polices que l'original n'avait pas, et le résultat gonfle. Mesuré
     * sur un document de trois pages de 2 316 octets :
     * ebook 173 %, screen 174 %, printer 443 %. Le profil n'y change rien — c'est la
     * réécriture elle-même qui coûte. Un scan, lui, descend bien à 52 % en « screen ».
     *
     * On rend donc l'original quand la réécriture n'a rien gagné. Le visiteur voit la taille
     * dans le panneau de résultat : il constate que son fichier était déjà optimisé, au lieu
     * de repartir avec 73 % de poids en plus en croyant l'avoir allégé.
     */
    const [avant, apres] = await Promise.all([stat(inputPath), stat(out)]);
    if (apres.size >= avant.size) {
      await copyFile(inputPath, out);
    }
  });
}
