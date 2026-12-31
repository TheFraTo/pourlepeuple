import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { escapeXml } from '../../utils/svg.js';
import { SHARP_INPUT } from './process.js';
import type { ImageResult } from './compress.service.js';

export interface MemeOptions {
  top?: string;
  bottom?: string;
}

/**
 * Longueur maximale d'un texte de mème.
 *
 * `fieldSize: 100 Ko` (plugins/upload.ts) autorise aujourd'hui ~100 000 caractères par champ.
 * Rendre autant de glyphes Impact avec contour via librsvg coûte des MINUTES de processeur :
 * mesuré à 294 s pour 2 champs pleins, ramené à 0,20 s par cette borne (le refus intervient
 * avant toute ouverture de fichier par sharp).
 *
 * PRÉCISION IMPORTANTE, vérifiée par la mesure et contraire à l'intuition : ce rendu ne gèle
 * PAS l'event loop. librsvg travaille dans le threadpool libuv — un battement à 50 ms n'accuse
 * que 11,8 ms de retard médian pendant 274 s de rendu. Le danger réel est la SATURATION de ce
 * threadpool (4 fils par défaut) : quatre requêtes suffisent à paralyser toutes les E/S. Ne pas
 * confondre avec le chemin pdf-lib, lui vraiment synchrone (40,6 s de boucle gelée mesurés).
 *
 * 300 caractères, c'est déjà quatre fois plus qu'un mème lisible. Aucun usage n'en pâtit :
 * l'outil est un éditeur côté client (tools.ts, editor: true), aucun formulaire ne poste ici.
 *
 * Cette borne ne suffit pas seule : le coût dépend surtout de la TAILLE DE L'IMAGE. C'est la
 * mise en file (runHeavy), plus bas, qui borne la mémoire.
 */
const MAX_TEXTE = 300;

/** Ajoute un texte haut/bas façon mème (Impact, contour noir). */
export async function memeImage(inputPath: string, opts: MemeOptions): Promise<ImageResult> {
  const top = (opts.top ?? '').trim().toUpperCase();
  const bottom = (opts.bottom ?? '').trim().toUpperCase();
  if (!top && !bottom) throw new AppError('Indiquez au moins un texte (haut ou bas).', 400);
  for (const t of [top, bottom]) {
    if (t.length > MAX_TEXTE) {
      throw new AppError(`Texte trop long : ${t.length} caractères (maximum ${MAX_TEXTE}).`, 400);
    }
  }

  const img = sharp(inputPath, SHARP_INPUT);
  const meta = await img.metadata();
  const W = meta.width ?? 800;
  const H = meta.height ?? 600;
  const ext = meta.format === 'jpeg' ? 'jpg' : meta.format ?? 'png';

  const fs = Math.round(W / 11);
  const stroke = Math.max(2, Math.round(fs / 12));
  const line = (t: string, y: number): string =>
    t
      ? `<text x="50%" y="${y}" font-family="Impact, 'Arial Black', sans-serif" font-weight="900"
           font-size="${fs}" fill="#ffffff" stroke="#000000" stroke-width="${stroke}" paint-order="stroke"
           text-anchor="middle">${escapeXml(t)}</text>`
      : '';

  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    ${line(top, Math.round(fs * 1.05))}
    ${line(bottom, H - Math.round(fs * 0.4))}
  </svg>`;

  const out = outputPath(`meme.${ext}`);
  await runHeavy(() => img.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).toFile(out));
  return { path: out, ext };
}
