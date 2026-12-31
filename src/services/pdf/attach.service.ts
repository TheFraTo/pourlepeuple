import { readFile, writeFile } from 'node:fs/promises';
import { outputPath } from '../../utils/tmp.js';
import { sanitizeBaseName } from '../../utils/tmp.js';
import { loadPdf } from './load.js';
import { runHeavy } from '../../utils/concurrency.js';

/**
 * Embarque un fichier dans un PDF (pièce jointe).
 *
 * Sous la file lourde comme tous les traitements pdf-lib : `load()` matérialise le document
 * entier en mémoire et `save()` le re-sérialise. Mesuré sur 1 000 pages — 301 ms de
 * chargement, 827 ms de sauvegarde, 82 Mo de mémoire de travail — pour un fichier d'entrée
 * d'un seul mégaoctet, quand le plafond de téléversement est à 100 Mo.
 */
export function attachToPdf(pdfPath: string, filePath: string, fileName: string): Promise<string> {
  return runHeavy(async () => {
    const doc = await loadPdf(pdfPath);
    const bytes = await readFile(filePath);
    await doc.attach(bytes, sanitizeBaseName(fileName), {
      mimeType: 'application/octet-stream',
      description: `Pièce jointe : ${sanitizeBaseName(fileName)}`,
    });
    const dest = outputPath('avec-piece-jointe.pdf');
    await writeFile(dest, await doc.save());
    return dest;
  });
}
