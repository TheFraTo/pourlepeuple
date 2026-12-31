import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';
import { loadPdf } from './load.js';

/**
 * Plafond d'indices produits par `parseRanges`, même plafond de sortie qu'organize.service.
 *
 * Indispensable : chaque token est validé contre `totalPages`, mais RIEN n'empêchait de les
 * répéter. `ranges=1-100,` répété 400 fois (≈ 2,8 Ko, qui tient dans la requête) produisait
 * 40 000 indices ; `addPage` parcourant tout le tableau `Kids` à chaque insertion, le coût est
 * en O(N²) 100 % SYNCHRONE — mesuré à ~30 s d'event loop gelée sur une machine bien plus rapide
 * que le serveur. Ni `requestTimeout` ni les délais nginx n'interrompent une boucle synchrone, et pm2
 * ne redémarre pas un process vivant-mais-bloqué.
 */
const MAX_OUTPUT_PAGES = 1000;

/**
 * Convertit une spécification de plages ("1-3,5,8-") en indices 0-based,
 * validés contre le nombre total de pages et bornés à `MAX_OUTPUT_PAGES`.
 */
export function parseRanges(spec: string, totalPages: number): number[] {
  const clean = spec.replace(/\s+/g, '');
  if (!clean) throw new AppError('Paramètre "ranges" vide.', 400);

  const indices: number[] = [];

  for (const token of clean.split(',')) {
    if (token === '') throw new AppError('Plage vide détectée.', 400);

    const match = token.match(/^(\d+)?(-)?(\d+)?$/);
    if (!match) throw new AppError(`Plage invalide : "${token}"`, 400);

    const [, startStr, dash, endStr] = match;

    // Token sans aucun chiffre (ex: "-") → invalide
    if (!startStr && !endStr) throw new AppError(`Plage invalide : "${token}"`, 400);

    const start = startStr ? Number.parseInt(startStr, 10) : 1;
    const end = endStr ? Number.parseInt(endStr, 10) : dash ? totalPages : start;

    if (start < 1 || end < 1 || start > totalPages || end > totalPages || start > end) {
      throw new AppError(`Plage hors limites (1-${totalPages}) : "${token}"`, 400);
    }

    // Contrôle DANS la boucle : on ne construit jamais le tableau géant avant de le refuser.
    for (let p = start; p <= end; p += 1) {
      if (indices.length >= MAX_OUTPUT_PAGES) {
        throw new AppError(`Trop de pages en sortie (maximum ${MAX_OUTPUT_PAGES}).`, 413);
      }
      indices.push(p - 1);
    }
  }

  return indices;
}

/** Extrait les pages décrites par `ranges` vers un nouveau PDF. Renvoie le chemin de sortie. */
export async function splitPdf(inputPath: string, ranges: string): Promise<string> {
  const src = await loadPdf(inputPath);
  const total = src.getPageCount();
  const indices = parseRanges(ranges, total);

  // Encadré par la file d'attente, comme tous les services pdf-lib.
  return runHeavy(async () => {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach((page) => out.addPage(page));

    const dest = outputPath('extrait.pdf');
    await writeFile(dest, await out.save());
    return dest;
  });
}
