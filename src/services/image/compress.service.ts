import sharp, { type Sharp } from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT } from './process.js';

export interface ImageResult {
  path: string;
  ext: string;
}

/**
 * Recompresse une image dans son format d'origine, qualité quasi-sans-perte
 * perceptible (mozjpeg pour JPEG, palette pour PNG, etc.).
 */
export async function compressImage(inputPath: string, quality = 80): Promise<ImageResult> {
  const img = sharp(inputPath, SHARP_INPUT).rotate(); // auto-orientation EXIF
  const meta = await img.metadata();

  let ext: string;
  let pipe: Sharp;

  switch (meta.format) {
    case 'jpeg':
      pipe = img.jpeg({ quality, mozjpeg: true });
      ext = 'jpg';
      break;
    case 'png':
      pipe = img.png({ compressionLevel: 9, palette: true, quality });
      ext = 'png';
      break;
    case 'webp':
      pipe = img.webp({ quality });
      ext = 'webp';
      break;
    case 'tiff':
      pipe = img.tiff({ quality });
      ext = 'tiff';
      break;
    // Un AVIF EST un HEIF : sharp rapporte `format: 'heif'`, jamais 'avif'. Le cas
    // 'avif' etait donc inatteignable, et toute image AVIF ou HEIC tombait sur le
    // `default` ci-dessous, qui leve une 415. On sort en AVIF parce que c'est le seul
    // encodage HEIF disponible : mesure sous Linux, `heifsave` refuse la compression
    // HEVC (« Unsupported compression »), faute d'encodeur x265 dans libvips.
    case 'heif':
      pipe = img.avif({ quality });
      ext = 'avif';
      break;
    case 'gif':
      pipe = img.gif();
      ext = 'gif';
      break;
    default:
      throw new AppError(`Format image non pris en charge : ${meta.format ?? 'inconnu'}.`, 415);
  }

  const out = outputPath(`compresse.${ext}`);
  await runHeavy(() => pipe.toFile(out));
  return { path: out, ext };
}
