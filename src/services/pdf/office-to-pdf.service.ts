import { mkdtemp, readdir, rm, copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/env.js';
import { run } from '../../utils/exec.js';
import { argumentProfil } from './libreoffice-profil.js';
import { isolerBureautique } from '../../utils/isolation.js';
import { outputPath } from '../../utils/tmp.js';
import { AppError, MESSAGE_FICHIER_VIDE, MESSAGE_LIBREOFFICE_DELAI, estDelaiDepasse } from '../../utils/errors.js';

const ALLOWED = new Set([
  '.doc', '.docx', '.odt', '.rtf', '.txt',
  '.ppt', '.pptx', '.odp',
  '.xls', '.xlsx', '.ods', '.csv',
]);

/**
 * Convertit un document bureautique en PDF via LibreOffice headless.
 * On ne pré-teste pas `--version` (lent/instable au démarrage à froid sous Windows) :
 * on lance la conversion et on mappe ENOENT → 503 (binaire absent), le reste → 422.
 */
export async function officeToPdf(inputPath: string, originalName: string): Promise<string> {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED.has(ext)) {
    throw new AppError(`Format non pris en charge : "${ext || 'inconnu'}".`, 415);
  }

  // Un document vide n'échoue pas : LibreOffice en tire une PAGE BLANCHE, rendue en 200
  // comme un succès (mesuré sous Linux avec un .docx de 0 octet). C'est la famille de
  // défauts à éviter — un fichier vide livré comme un résultat.
  if ((await stat(inputPath)).size === 0) throw new AppError(MESSAGE_FICHIER_VIDE, 422);

  const bin = config.libreoffice.bin;
  const workdir = await mkdtemp(path.join(config.dirs.output, 'lo-'));
  try {
    // LibreOffice infère le format depuis l'extension : on copie avec la bonne.
    const src = path.join(workdir, `in${ext}`);
    await copyFile(inputPath, src);

    const profil = await argumentProfil(workdir);

    // LibreOffice suit les références externes des documents qu'on lui donne : un `.docx`
    // portant une relation d'image `TargetMode="External"` vers http://… déclenche une vraie
    // requête sortante. Constaté avec un serveur d'écoute — l'outil « Office en PDF » accepte
    // un document du visiteur, donc n'importe qui pouvait faire sonder le réseau interne.
    // On lui retire donc le réseau et les données du serveur.
    const cmd = await isolerBureautique({
      bin,
      args: [
        '--headless', '--norestore',
        profil,
        '--convert-to', 'pdf', '--outdir', workdir, src,
      ],
    }, workdir);

    try {
      await run(cmd.bin, cmd.args, { timeoutMs: 180_000 });
    } catch (err) {
      // Enveloppé, un binaire absent ne remonte plus en ENOENT mais en code 127 émis par
      // l'enveloppe : sans ce second test, une installation manquante passerait pour un
      // document illisible et enverrait le visiteur chercher au mauvais endroit.
      const e = err as { code?: string | number };
      if (e.code === 'ENOENT' || e.code === 127) {
        throw new AppError(
          `LibreOffice introuvable ("${bin}"). Installez-le (apt install libreoffice) ou ajustez LIBREOFFICE_BIN.`,
          503,
        );
      }
      if (estDelaiDepasse(err)) throw new AppError(MESSAGE_LIBREOFFICE_DELAI, 422);
      throw new AppError('La conversion a échoué (document non convertible ?).', 422);
    }

    const pdf = (await readdir(workdir)).find((f) => f.toLowerCase().endsWith('.pdf'));
    if (!pdf) throw new AppError('La conversion n’a produit aucun PDF.', 422);

    const out = outputPath('converti.pdf');
    await copyFile(path.join(workdir, pdf), out);
    return out;
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
