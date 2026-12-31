import { processImage, hexToRgb, clampNum, type ImageResult } from './process.js';

/** Noir et blanc. */
export const grayscaleImage = (p: string): Promise<ImageResult> =>
  processImage(p, 'noir-et-blanc', (img) => img.grayscale());

/** Sépia (matrice de recombinaison classique). */
export const sepiaImage = (p: string): Promise<ImageResult> =>
  processImage(p, 'sepia', (img) =>
    img.recomb([
      [0.393, 0.769, 0.189],
      [0.349, 0.686, 0.168],
      [0.272, 0.534, 0.131],
    ]),
  );

/** Négatif (inversion des couleurs, alpha préservé). */
export const invertImage = (p: string): Promise<ImageResult> =>
  processImage(p, 'negatif', (img) => img.negate({ alpha: false }));

/**
 * Seuil (binarisation noir/blanc) — toujours rendu en PNG.
 *
 * Une image à deux niveaux est le pire cas possible pour le JPEG : sa compression travaille
 * par blocs de fréquences, et un contour franc entre 0 et 255 y produit un halo de valeurs
 * intermédiaires. Or l'outil conservait le format d'entrée. Mesuré avec
 * une photo : 146 valeurs distinctes en sortie au lieu de 2 — l'image annoncée « à deux
 * niveaux » n'en avait plus rien. Le PNG est sans perte : deux niveaux entrent, deux
 * niveaux sortent, et le fichier est en outre bien plus léger sur ce type d'image.
 */
export const thresholdImage = (p: string, t?: number): Promise<ImageResult> =>
  processImage(p, 'seuil', (img) => img.threshold(clampNum(t, 128, 1, 255)), { forceFormat: 'png' });

/** Normaliser (étirement du contraste). */
export const normalizeImage = (p: string): Promise<ImageResult> =>
  processImage(p, 'normalise', (img) => img.normalize());

/** Teinter avec une couleur. */
export const tintImage = (p: string, hex?: string): Promise<ImageResult> =>
  processImage(p, 'teinte', (img) => img.tint(hexToRgb(hex, { r: 230, g: 180, b: 90 })));

export interface AdjustOptions {
  brightness?: number;
  saturation?: number;
  hue?: number;
  contrast?: number;
  gamma?: number;
}

/** Ajustements combinés : luminosité, contraste, saturation, teinte, gamma. */
export const adjustImage = (p: string, o: AdjustOptions): Promise<ImageResult> =>
  processImage(p, 'ajuste', (img) => {
    let x = img;
    const mod: { brightness?: number; saturation?: number; hue?: number } = {};
    if (o.brightness !== undefined) mod.brightness = clampNum(o.brightness, 1, 0.1, 3);
    if (o.saturation !== undefined) mod.saturation = clampNum(o.saturation, 1, 0, 3);
    if (o.hue !== undefined) mod.hue = Math.round(clampNum(o.hue, 0, -360, 360));
    if (Object.keys(mod).length) x = x.modulate(mod);
    if (o.contrast !== undefined && o.contrast !== 1) {
      const a = clampNum(o.contrast, 1, 0.1, 3);
      x = x.linear(a, 128 * (1 - a));
    }
    if (o.gamma !== undefined && o.gamma > 1) {
      x = x.gamma(clampNum(o.gamma, 1, 1, 3));
    }
    return x;
  });
