import { readFile } from 'node:fs/promises';
import { createHash, randomInt } from 'node:crypto';
import exifr from 'exifr';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { clampInt } from '../../utils/parse.js';
import { AppError } from '../../utils/errors.js';
import { processImage, encodeImage, encodeImageDansCreneau, SHARP_INPUT, type ImageResult } from '../image/process.js';
import { runHeavy } from '../../utils/concurrency.js';

/** Supprime les métadonnées (EXIF/GPS/ICC) d'une image en la ré-encodant. */
export const stripExifImage = (p: string): Promise<ImageResult> =>
  processImage(p, 'sans-metadonnees', (img) => img);

export interface ExifResult {
  hasExif: boolean;
  fields: Array<{ label: string; value: string }>;
  gps: { lat: number; lon: number; mapUrl: string } | null;
}

/** Lit et présente les métadonnées EXIF (appareil, date, GPS…) en données structurées. */
export async function readExifData(inputPath: string): Promise<ExifResult> {
  const buf = await readFile(inputPath);
  let data: Record<string, unknown> | null = null;
  try {
    data = (await exifr.parse(buf, true)) as Record<string, unknown> | null;
  } catch {
    data = null;
  }

  const fields: Array<{ label: string; value: string }> = [];
  const add = (label: string, value: unknown): void => {
    if (value !== undefined && value !== null && value !== '') fields.push({ label, value: String(value) });
  };
  let gps: ExifResult['gps'] = null;

  if (data && Object.keys(data).length > 0) {
    // ── Ce qui IDENTIFIE, en premier ─────────────────────────────────────────
    // C'est la raison d'être de cet outil : montrer au visiteur ce que sa photo révèle de
    // LUI. La liste blanche d'origine n'en gardait rien — sur une image portant Artist,
    // Copyright et ImageDescription, l'écran n'affichait que « Canon EOS 5D » et « sharp ».
    // Le nom de l'auteur, sa mention de droits et sa description libre restaient cachés,
    // alors que ce sont exactement les champs qu'il faut voir avant de publier une image.
    add('Auteur', data.Artist ?? data.XPAuthor ?? data.OwnerName);
    add('Droits', data.Copyright);
    add('Description', data.ImageDescription ?? data.XPTitle);
    add('Commentaire', data.UserComment ?? data.XPComment);
    add('Mots-clés', data.XPKeywords);
    // Un numéro de série suit un appareil toute sa vie : il relie entre elles toutes les
    // photos prises avec, même publiées sous des identités différentes.
    add('N° de série de l’appareil', data.SerialNumber ?? data.BodySerialNumber);
    add('N° de série de l’objectif', data.LensSerialNumber);

    // ── L'appareil et la prise de vue ────────────────────────────────────────
    add('Appareil', [data.Make, data.Model].filter(Boolean).join(' '));
    add('Objectif', data.LensModel);
    add('Date de prise', data.DateTimeOriginal ?? data.CreateDate);
    add('Date de modification', data.ModifyDate);
    add('Logiciel', data.Software);

    const lat = data.latitude as number | undefined;
    const lon = data.longitude as number | undefined;
    if (typeof lat === 'number' && typeof lon === 'number') {
      gps = { lat, lon, mapUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}` };
    }

    add('ISO', data.ISO);
    add('Ouverture', data.FNumber ? `f/${data.FNumber}` : undefined);
    add('Vitesse', data.ExposureTime ? `${data.ExposureTime}s` : undefined);
    add('Focale', data.FocalLength ? `${data.FocalLength} mm` : undefined);
    add('Dimensions', data.ExifImageWidth && data.ExifImageHeight
      ? `${data.ExifImageWidth} × ${data.ExifImageHeight}` : undefined);
    add('Orientation', data.Orientation);
  }

  return { hasExif: fields.length > 0 || gps !== null, fields, gps };
}

export interface HashResult {
  filename: string;
  size: number;
  md5: string;
  sha1: string;
  sha256: string;
}

/** Empreintes MD5 / SHA-1 / SHA-256 d'un fichier (vérification d'intégrité). */
export async function hashFileData(inputPath: string, originalName: string): Promise<HashResult> {
  const buf = await readFile(inputPath);
  return {
    filename: originalName,
    size: buf.length,
    md5: createHash('md5').update(buf).digest('hex'),
    sha1: createHash('sha1').update(buf).digest('hex'),
    sha256: createHash('sha256').update(buf).digest('hex'),
  };
}

export interface FileTypeResult {
  filename: string;
  claimedExt: string | null;
  detectedMime: string | null;
  detectedExt: string | null;
  mismatch: boolean;
}

/**
 * Extensions qui désignent EXACTEMENT le même format.
 *
 * Sans cette table, l'outil criait au loup sur des fichiers parfaitement honnêtes : la
 * bibliothèque rend « jpg » pour toute image JPEG et « tif » pour tout TIFF, si bien qu'une
 * photo nommée `photo.jpeg` — l'orthographe la plus répandue, celle de l'appareil photo —
 * était signalée comme déguisée. Mesuré : `photo.jpeg` et `scan.tiff`
 * déclenchaient tous deux l'alerte rouge.
 *
 * Sur un outil de confidentialité, une fausse alerte coûte plus cher qu'ailleurs : elle
 * apprend au visiteur à ignorer l'avertissement, y compris le jour où il est fondé.
 */
const SYNONYMES: Record<string, string> = {
  jpeg: 'jpg', jpe: 'jpg', jfif: 'jpg',
  tiff: 'tif',
  htm: 'html',
  mpeg: 'mpg', mpe: 'mpg',
  midi: 'mid',
  aiff: 'aif',
  yml: 'yaml',
  m4b: 'm4a', m4v: 'mp4',
  // La bibliothèque rend « heic » pour les deux variantes du format d'Apple. Une photo
  // d'iPhone nommée `.heif` déclenchait donc l'alerte, soit exactement le cas que cette
  // table existe pour supprimer.
  heif: 'heic',
  qt: 'mov',
};

/**
 * Formats dont le contenu est légitimement un autre format.
 *
 * Un `.docx`, un `.odt`, un `.epub` ou un `.apk` SONT des archives ZIP ; selon les octets
 * exacts de l'en-tête, la bibliothèque rend tantôt le format précis, tantôt « zip ». Ce
 * n'est pas un déguisement.
 */
const CONTENANTS: Record<string, readonly string[]> = {
  zip: ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'jar', 'apk', 'kmz', 'xpi'],
  xml: ['svg', 'xhtml', 'rss', 'atom'],
};

const canonique = (ext: string): string => SYNONYMES[ext] ?? ext;

/**
 * Vrai si l'extension annoncée est compatible avec le type réellement détecté.
 *
 * La relation est SYMÉTRIQUE : un `.docx` reconnu « zip » n'est pas un déguisement, et un
 * `.docx` renommé `.zip` non plus — c'est même la manipulation courante pour aller regarder
 * l'intérieur d'un document.
 */
function typesCompatibles(reel: string, annonce: string): boolean {
  const a = canonique(reel);
  const b = canonique(annonce);
  if (a === b) return true;
  return (CONTENANTS[a] ?? []).includes(b) || (CONTENANTS[b] ?? []).includes(a);
}

/** Détecte le type RÉEL d'un fichier (octets magiques) vs son extension annoncée. */
export async function detectFileTypeData(inputPath: string, originalName: string): Promise<FileTypeResult> {
  const buf = await readFile(inputPath);
  const ft = await fileTypeFromBuffer(buf);
  const claimed = originalName.includes('.') ? originalName.split('.').pop()!.toLowerCase() : '';
  return {
    filename: originalName,
    claimedExt: claimed || null,
    detectedMime: ft ? ft.mime : null,
    detectedExt: ft ? ft.ext : null,
    mismatch: Boolean(ft && claimed && !typesCompatibles(ft.ext, claimed)),
  };
}

const SETS = {
  lower: 'abcdefghijkmnpqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digits: '23456789',
  symbols: '!@#$%&*-_=+?',
};

/** Génère des mots de passe forts (aléatoire cryptographique). */
export function generatePasswords(opts: { length?: number; count?: number; symbols?: boolean }): { passwords: string[] } {
  const len = clampInt(opts.length, 20, 6, 128);
  const count = clampInt(opts.count, 5, 1, 50);
  const alphabet = SETS.lower + SETS.upper + SETS.digits + (opts.symbols === false ? '' : SETS.symbols);
  const gen = (): string => Array.from({ length: len }, () => alphabet[randomInt(alphabet.length)]).join('');
  return { passwords: Array.from({ length: count }, gen) };
}

/** Caviardage : brûle des rectangles noirs opaques sur une image (zones JSON [{x,y,w,h}]). */
export async function redactImage(inputPath: string, regionsJson: string): Promise<ImageResult> {
  let regions: Array<{ x?: number; y?: number; w?: number; h?: number }>;
  try {
    const parsed = JSON.parse(regionsJson);
    regions = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    throw new AppError('Zones invalides — JSON attendu, ex. [{"x":10,"y":10,"w":100,"h":40}].', 400);
  }

  const base = sharp(inputPath, SHARP_INPUT).rotate();
  const meta = await base.metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;

  const boxes = regions
    .filter((r) => r && Number(r.w) > 0 && Number(r.h) > 0)
    .map((r) => {
      const left = Math.max(0, Math.min(W - 1, Math.round(Number(r.x) || 0)));
      const top = Math.max(0, Math.min(H - 1, Math.round(Number(r.y) || 0)));
      const width = Math.max(1, Math.min(W - left, Math.round(Number(r.w))));
      const height = Math.max(1, Math.min(H - top, Math.round(Number(r.h))));
      return {
        input: { create: { width, height, channels: 4 as const, background: { r: 0, g: 0, b: 0, alpha: 1 } } },
        left,
        top,
      };
    });
  if (!boxes.length) throw new AppError('Aucune zone valide à caviarder.', 400);

  // Les controles d'entree ci-dessus restent hors file : une requete sans zone valide doit
  // etre refusee sans consommer une place. En revanche `toBuffer()` materialise l'image
  // entiere, et il etait dehors alors que le seul encodage etait dedans.
  return runHeavy(async () => {
    const full = await base.toBuffer();
    return encodeImageDansCreneau(sharp(full).composite(boxes), meta.format, 'caviarde');
  });
}
