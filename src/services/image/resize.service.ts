import sharp, { type FitEnum } from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import type { ImageResult } from './compress.service.js';

export interface ResizeOptions {
  width?: number;
  height?: number;
  fit?: string;
  percent?: number;
}

const FITS = new Set(['cover', 'contain', 'fill', 'inside', 'outside']);

// Plafonds de sortie : sur une petite machine, une demande width=100000&height=100000
// ferait allouer ~40 Go à sharp → OOM (tout le serveur tombe). On borne AVANT le resize.
const MAX_SIDE = 20_000; // px par côté
const MAX_PIXELS = 100_000_000; // 100 Mpx en sortie (cohérent avec SHARP_INPUT en entrée)

/** Redimensionne une image (px via width/height, ou échelle via percent). */
export async function resizeImage(inputPath: string, opts: ResizeOptions): Promise<ImageResult> {
  // limitInputPixels : sharp(...) brut ici contournait le plafond projet SHARP_INPUT — on le rétablit
  // pour que le DÉCODAGE d'une image-bombe en entrée soit aussi borné.
  const img = sharp(inputPath, { failOn: 'error', limitInputPixels: MAX_PIXELS }).rotate();
  const meta = await img.metadata();
  const ext = meta.format === 'jpeg' ? 'jpg' : meta.format ?? 'png';

  let { width, height } = opts;

  if (opts.percent !== undefined) {
    if (!Number.isFinite(opts.percent) || opts.percent <= 0 || opts.percent > 1000) {
      throw new AppError('Pourcentage invalide (1 à 1000).', 400);
    }
    width = Math.max(1, Math.round((meta.width ?? 0) * (opts.percent / 100)));
    height = undefined; // ratio préservé
  }

  if (!width && !height) {
    throw new AppError('Indiquez une largeur, une hauteur ou un pourcentage.', 400);
  }

  // Validation numérique stricte (toInt peut laisser passer des valeurs énormes ou non finies).
  for (const [k, v] of [['largeur', width], ['hauteur', height]] as const) {
    if (v !== undefined && (!Number.isFinite(v) || v < 1)) {
      throw new AppError(`Valeur de ${k} invalide.`, 400);
    }
  }

  // Projette les dimensions de sortie (borne haute, quel que soit le mode "fit") et rejette si démesuré.
  const ow = meta.width ?? 0, oh = meta.height ?? 0;
  const projW = width ?? (height && oh ? Math.round((height * ow) / oh) : ow);
  const projH = height ?? (width && ow ? Math.round((width * oh) / ow) : oh);
  if (projW > MAX_SIDE || projH > MAX_SIDE || projW * projH > MAX_PIXELS) {
    throw new AppError(
      `Dimensions de sortie trop grandes (maximum ${MAX_SIDE} px par côté et ${MAX_PIXELS / 1_000_000} Mpx au total).`,
      413,
    );
  }

  const fit = (opts.fit ?? 'inside').toLowerCase();
  if (!FITS.has(fit)) {
    throw new AppError(`Mode "fit" invalide : "${opts.fit}" (cover|contain|fill|inside|outside).`, 400);
  }

  const out = outputPath(`redimensionne.${ext}`);
  await runHeavy(() => img.resize({ width, height, fit: fit as keyof FitEnum, withoutEnlargement: false }).toFile(out));
  return { path: out, ext };
}
