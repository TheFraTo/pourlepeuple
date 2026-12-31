import sharp, { type Sharp } from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import type { ImageResult } from './compress.service.js';

// --- Configuration libvips au démarrage ------------------------------------------------------
// Deux threads libvips par traitement : ce qui compte est le temps d'attente d'une personne
// seule, pas le débit. HEAVY_CONCURRENCY (2) × 2 = 4 threads au pic.
//
// C'est la mémoire qui limite, pas le calcul : une image proche du plafond d'entrée coûte
// jusqu'à 1,5 Go. Voir ecosystem.config.cjs pour les mesures.
sharp.concurrency(2);
// Cache libvips minimal : évite d'accumuler des buffers volumineux en mémoire.
sharp.cache({ files: 0, items: 0, memory: 64 });

/**
 * Plafond d'entrée en pixels (≈ 100 Mpx). Au-delà, sharp refuse de décoder l'image
 * (protection « image bomb » + RAM). À passer en 2ᵉ argument de chaque `sharp(input, …)`.
 * 100 Mpx ≈ une photo 10000×10000 : large pour les usages réels, sûr pour le serveur.
 */
export const SHARP_INPUT = { failOn: 'error' as const, limitInputPixels: 100_000_000 };

/**
 * Applique `fn` à `items` avec au plus `limit` exécutions concurrentes (préserve l'ordre).
 * Évite qu'une requête de 20 images ne lance 20 pipelines libvips d'un coup.
 */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const n = Math.max(1, Math.min(limit, items.length || 1));
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await fn(items[i]!, i);
    }
  }
  await Promise.all(Array.from({ length: n }, () => worker()));
  return out;
}

/**
 * Charge une image (auto-orientation EXIF), applique une transformation sharp, puis
 * ré-encode dans le format d'origine (ou PNG si forcé / format inconnu) et écrit le fichier.
 * Mutualise la plomberie commune à tous les filtres image (X5.2).
 */
/** Encode un pipeline sharp dans le format demandé (ou png par défaut) et écrit le fichier. */
/**
 * Encode et ecrit le fichier SANS prendre de creneau dans la file lourde.
 *
 * A n'appeler QUE depuis un contexte qui en detient deja un. Le semaphore n'est pas
 * reentrant : une seconde prise depuis l'interieur attendrait un creneau que seul
 * l'appelant peut liberer, soit 45 s d'attente puis une erreur 503 — un blocage
 * qu'on s'inflige a soi-meme.
 */
export async function encodeImageDansCreneau(
  pipe: Sharp, fmt: string | undefined, baseName: string,
): Promise<ImageResult> {
  let out = pipe;
  let ext: string;
  switch (fmt) {
    case 'jpg':
    case 'jpeg':
      out = out.jpeg({ quality: 90, mozjpeg: true });
      ext = 'jpg';
      break;
    case 'webp':
      out = out.webp({ quality: 90 });
      ext = 'webp';
      break;
    case 'tiff':
      out = out.tiff({ quality: 90 });
      ext = 'tiff';
      break;
    case 'avif':
      out = out.avif({ quality: 60 });
      ext = 'avif';
      break;
    case 'png':
    default:
      out = out.png({ compressionLevel: 9 });
      ext = 'png';
      break;
  }
  const dest = outputPath(`${baseName}.${ext}`);
  await out.toFile(dest);
  return { path: dest, ext };
}

/**
 * Encode et ecrit le fichier EN PRENANT un creneau de la file lourde.
 *
 * C'est le point de passage unique de tout le travail image : `toFile()` est l'endroit
 * ou libvips decode, transforme et reencode reellement. Avant ce garde-fou, 14 services
 * image sur 18 n'avaient aucune limite de concurrence — dont les plus gourmands. Une
 * poignee de requetes simultanees sur de grandes images pouvait donc depasser tout ce
 * que le dimensionnement memoire prevoyait.
 */
export function encodeImage(
  pipe: Sharp, fmt: string | undefined, baseName: string,
): Promise<ImageResult> {
  return runHeavy(() => encodeImageDansCreneau(pipe, fmt, baseName));
}

export async function processImage(
  inputPath: string,
  baseName: string,
  transform: (img: Sharp) => Sharp,
  opts: { forceFormat?: 'png' | 'jpg' } = {},
): Promise<ImageResult> {
  const img = sharp(inputPath, SHARP_INPUT).rotate();
  const meta = await img.metadata();
  return encodeImage(transform(img), opts.forceFormat ?? meta.format, baseName);
}

/**
 * Convertit un code couleur (#rgb, #rrggbb, ou rrggbb) en {r,g,b}.
 *
 * Un champ VIDE prend la valeur par défaut : c'est le cas normal, le visiteur n'a rien
 * saisi. Un champ REMPLI mais illisible est refusé, il ne retombe pas sur le défaut.
 *
 * La différence n'est pas théorique. Les champs couleur de « Remplacer une couleur » sont
 * des champs de texte libre (le gabarit affiche « #ffffff »), et le repli silencieux y
 * produisait un résultat faux SANS le dire : mesuré avec une image
 * mi-blanche mi-rouge, demander de remplacer « rouge » par du vert repeignait la moitié
 * BLANCHE en vert et laissait le rouge intact. Le visiteur reçoit une image modifiée, en
 * code 200, et croit avoir fait ce qu'il demandait.
 */
export function hexToRgb(hex: string | undefined, fallback = { r: 255, g: 255, b: 255 }): { r: number; g: number; b: number } {
  if (hex === undefined || hex.trim() === '') return fallback;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) {
    throw new AppError(
      `Code couleur illisible : « ${hex.trim().slice(0, 24)} ». `
      + 'Attendu : un code hexadécimal, par exemple #ff0000 pour du rouge (la forme courte #f00 est acceptée).',
      400,
    );
  }
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export const clampNum = (v: number | undefined, def: number, min: number, max: number): number =>
  v === undefined || !Number.isFinite(v) ? def : Math.min(max, Math.max(min, v));

export type { ImageResult };
