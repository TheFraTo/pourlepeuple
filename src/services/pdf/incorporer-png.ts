import sharp, { type Sharp } from 'sharp';
import { degrees, drawImage, type PDFDocument, type PDFPage, type PDFRef } from 'pdf-lib';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from '../image/process.js';

/**
 * Incorporer une image PNG dans un PDF sans la garder décodée en mémoire.
 *
 * `embedPng` de pdf-lib est à éviter ici. Il décode en JavaScript, dans le processus
 * principal, et garde les pixels de CHAQUE image jusqu'à `save()`. Mesuré : 1,3 Go et 6 s de
 * site figé pour un seul PNG de 99 Mpx, qui pèse 0,4 Mo ; 3,2 Go pour six. Il décode aussi
 * toutes les vues d'un PNG animé avant de le refuser, ce qu'aucun plafond fondé sur les
 * dimensions annoncées ne voit.
 *
 * Or le PDF sait lire tel quel le flux compressé d'un PNG (FlateDecode, prédicteur 15). On
 * laisse donc sharp décoder et recompresser au fil de l'eau, hors de l'event loop, et seuls
 * les octets COMPRESSÉS restent en mémoire d'une image à l'autre. Exception : un PNG
 * entrelacé ne se décode pas au fil de l'eau, libvips le tient entier le temps de le relire.
 * C'est un pic par image, qui ne s'accumule pas, et que la limite commune borne.
 *
 * À appeler depuis un créneau `runHeavy` : ces fonctions n'en prennent pas.
 */

const MPX = 1_000_000;
const PNG_ILLISIBLE = 'Une image PNG est illisible ou endommagée.';

/** Pixels annoncés par un PNG, lus dans l'en-tête sans décoder. 413 au-dessus de la limite commune. */
export async function pixelsPng(chemin: string): Promise<number> {
  let l: number;
  let h: number;
  try {
    // Sans limite ICI seulement : on ne lit que l'en-tête, et sharp refuserait sinon avec un
    // message technique avant qu'on ait pu dire combien de pixels sont en cause.
    ({ width: l, height: h } = await sharp(chemin, { ...SHARP_INPUT, limitInputPixels: false }).metadata());
  } catch {
    throw new AppError(PNG_ILLISIBLE, 422);
  }
  const pixels = l * h;
  if (pixels > SHARP_INPUT.limitInputPixels) {
    throw new AppError(
      `Image PNG trop grande : ${l} × ${h}, soit ${Math.ceil(pixels / MPX)} mégapixels `
      + `(maximum ${SHARP_INPUT.limitInputPixels / MPX}). Réduisez ses dimensions, puis réessayez.`,
      413,
    );
  }
  return pixels;
}

interface FluxPng { donnees: Buffer; largeur: number; hauteur: number; profondeur: number; gris: boolean }

/** Encode en PNG, sans palette ni entrelacement (les défauts de sharp), et en extrait le flux. */
async function versFlux(pipe: Sharp): Promise<FluxPng> {
  return extraireFlux(await pipe.png().toBuffer());
}

/** Ne garde d'un PNG que son flux compressé, avec ce qu'il faut pour le relire. */
function extraireFlux(png: Buffer): FluxPng {
  const morceaux: Buffer[] = [];
  // Après la signature (8 octets) : longueur, type, données, somme de contrôle.
  for (let i = 8; i < png.length;) {
    const longueur = png.readUInt32BE(i);
    if (png.toString('latin1', i + 4, i + 8) === 'IDAT') morceaux.push(png.subarray(i + 8, i + 8 + longueur));
    i += 12 + longueur;
  }
  return {
    donnees: Buffer.concat(morceaux),
    largeur: png.readUInt32BE(16),
    hauteur: png.readUInt32BE(20),
    profondeur: png[24]!,
    gris: png[25] === 0,
  };
}

function enregistrer(doc: PDFDocument, f: FluxPng, masque?: PDFRef): PDFRef {
  return doc.context.register(doc.context.stream(f.donnees, {
    Type: 'XObject',
    Subtype: 'Image',
    Width: f.largeur,
    Height: f.hauteur,
    BitsPerComponent: f.profondeur,
    ColorSpace: f.gris ? 'DeviceGray' : 'DeviceRGB',
    Filter: 'FlateDecode',
    DecodeParms: {
      Predictor: 15, Colors: f.gris ? 1 : 3, BitsPerComponent: f.profondeur, Columns: f.largeur,
    },
    ...(masque ? { SMask: masque } : {}),
  }));
}

/** Image déjà enregistrée dans le document. `PDFImage` (JPEG de pdf-lib) convient aussi. */
export interface ImagePdf { ref: PDFRef; width: number; height: number }

/** Dessine une image sur une page. `page.drawImage` n'accepte que les images décodées par pdf-lib. */
export function dessinerImage(
  page: PDFPage, img: ImagePdf, boite: { x: number; y: number; width: number; height: number },
): void {
  const nom = page.node.newXObject('Image', img.ref);
  page.pushOperators(...drawImage(nom, { ...boite, rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0) }));
}

/** Incorpore un pipeline sharp OPAQUE (sans canal alpha). */
export async function incorporerOpaque(doc: PDFDocument, pipe: Sharp): Promise<ImagePdf> {
  const f = await versFlux(pipe);
  return { ref: enregistrer(doc, f), width: f.largeur, height: f.hauteur };
}

/** Incorpore un fichier PNG, transparence comprise. Un PNG animé donne sa première vue. */
export async function incorporerPng(doc: PDFDocument, chemin: string): Promise<ImagePdf> {
  await pixelsPng(chemin);
  const { couleurs, alpha } = await decoder(chemin);
  const masque = alpha && enregistrer(doc, alpha);
  return { ref: enregistrer(doc, couleurs, masque), width: couleurs.largeur, height: couleurs.hauteur };
}

async function decoder(chemin: string): Promise<{ couleurs: FluxPng; alpha?: FluxPng }> {
  // Seule la lecture de l'image est sous cette garde. Une erreur venue de pdf-lib doit rester
  // une erreur interne, pas accuser le fichier du visiteur.
  try {
    const { hasAlpha } = await sharp(chemin, SHARP_INPUT).metadata();
    const couleurs = await versFlux(sharp(chemin, SHARP_INPUT).removeAlpha().toColourspace('srgb'));
    if (!hasAlpha) return { couleurs };

    const png = await sharp(chemin, SHARP_INPUT).extractChannel('alpha').toColourspace('b-w').png().toBuffer();
    // Beaucoup de captures d'écran portent un canal alpha entièrement opaque : un masque n'y
    // servirait qu'à alourdir le PDF.
    const { channels } = await sharp(png, SHARP_INPUT).stats();
    return channels[0]!.min === 255 ? { couleurs } : { couleurs, alpha: extraireFlux(png) };
  } catch {
    throw new AppError(PNG_ILLISIBLE, 422);
  }
}
