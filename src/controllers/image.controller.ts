import type { FastifyRequest, FastifyReply } from 'fastify';
import { readMultipart, readFieldsOnly, type SavedFile } from '../utils/multipart.js';
import { sendFileAndCleanup } from '../utils/respond.js';
import { safeUnlink } from '../utils/tmp.js';
import { pick, clampInt, toInt, toFloat } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import { compressImage } from '../services/image/compress.service.js';
import { convertImage } from '../services/image/convert.service.js';
import { resizeImage } from '../services/image/resize.service.js';
import { cropImage } from '../services/image/crop.service.js';
import { rotateImage } from '../services/image/rotate.service.js';
import { watermarkImage } from '../services/image/watermark.service.js';
import { memeImage } from '../services/image/meme.service.js';
import { imagesToGif } from '../services/image/to-gif.service.js';
import { htmlToImage } from '../services/web/html.service.js';
import { rawToJpg } from '../services/image/raw-to-jpg.service.js';
import { removeImageBackground } from '../services/image/remove-bg.service.js';
import { grayscaleImage, sepiaImage, invertImage, thresholdImage, normalizeImage, tintImage, adjustImage } from '../services/image/filters.service.js';
import { blurImage, sharpenImage, medianImage, pixelateImage, blurRegionImage } from '../services/image/effects.service.js';
import { mirrorImage, borderImage, roundedCornersImage, trimImage } from '../services/image/geometry.service.js';
import { flattenTransparencyImage, extractChannelImage, replaceColorImage } from '../services/image/channel.service.js';
import { faviconZip, appIconsZip, socialCropsZip } from '../services/image/derive.service.js';
import { contactSheet, spriteSheet } from '../services/image/montage.service.js';
import { paletteColors, histogramDataUri, toBase64Data, lqipText } from '../services/image/analyze.service.js';
import { optimizeImage, daltonismImage } from '../services/image/misc.service.js';

const truthy = (v: string | undefined): boolean => ['1', 'true', 'on', 'oui', 'yes'].includes(String(v ?? '').toLowerCase());

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  tiff: 'image/tiff', avif: 'image/avif', gif: 'image/gif',
};
const mimeFor = (ext: string): string => MIME[ext] ?? 'application/octet-stream';

function singleImage(files: SavedFile[]): SavedFile {
  if (files.length !== 1) throw new AppError('Cet outil attend exactement 1 image.', 400);
  const f = files[0]!;
  if (!f.mimetype.startsWith('image/')) {
    throw new AppError(`Fichier non-image rejeté : ${f.originalName}`, 415);
  }
  return f;
}

export async function imageCompressHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const quality = clampInt(pick(fields, req.query, 'quality'), 80, 1, 100);
    const { path, ext } = await compressImage(file.path, quality);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `compresse.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageConvertHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const format = pick(fields, req.query, 'format') ?? 'jpg';
    const quality = clampInt(pick(fields, req.query, 'quality'), 90, 1, 100);
    const { path, ext } = await convertImage(file.path, format, quality);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `converti.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageResizeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await resizeImage(file.path, {
      width: toInt(pick(fields, req.query, 'width')),
      height: toInt(pick(fields, req.query, 'height')),
      fit: pick(fields, req.query, 'fit'),
      percent: toFloat(pick(fields, req.query, 'percent')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `redimensionne.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageCropHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await cropImage(file.path, {
      left: toInt(pick(fields, req.query, 'left')) ?? 0,
      top: toInt(pick(fields, req.query, 'top')) ?? 0,
      width: toInt(pick(fields, req.query, 'width')) ?? 0,
      height: toInt(pick(fields, req.query, 'height')) ?? 0,
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `recadre.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageRotateHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const angle = toInt(pick(fields, req.query, 'angle')) ?? 90;
    const { path, ext } = await rotateImage(file.path, angle);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `pivote.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageWatermarkHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await watermarkImage(file.path, {
      text: pick(fields, req.query, 'text') ?? '',
      opacity: toFloat(pick(fields, req.query, 'opacity')),
      size: toInt(pick(fields, req.query, 'size')),
      color: pick(fields, req.query, 'color'),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `filigrane.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageMemeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await memeImage(file.path, {
      top: pick(fields, req.query, 'top'),
      bottom: pick(fields, req.query, 'bottom'),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `meme.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageToGifHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    for (const f of files) {
      if (!f.mimetype.startsWith('image/')) throw new AppError(`Fichier non-image rejeté : ${f.originalName}`, 415);
    }
    const out = await imagesToGif(inputs, {
      delay: toInt(pick(fields, req.query, 'delay')),
      width: toInt(pick(fields, req.query, 'width')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'anime.gif', 'image/gif');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageFromHtmlHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const fields = await readFieldsOnly(req);
  const url = pick(fields, req.query, 'url');
  if (!url) throw new AppError('Paramètre "url" requis.', 400);
  const format = pick(fields, req.query, 'format') ?? 'jpg';
  const { path, ext } = await htmlToImage(url, format);
  return sendFileAndCleanup(reply, path, `page.${ext}`, mimeFor(ext));
}

export async function imageRawHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Cet outil attend exactement 1 fichier RAW.', 400);
    const quality = clampInt(pick(fields, req.query, 'quality'), 90, 1, 100);
    const { path, ext } = await rawToJpg(files[0]!.path, files[0]!.originalName, quality);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `converti.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imageRemoveBgHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const model = pick(fields, req.query, 'model') ?? 'small';
    const { path, ext } = await removeImageBackground(file.path, model);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `sans-fond.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

// ───────────────────────── Image (filtres couleur) ─────────────────────────

/** Fabrique un handler image « sans option » (filtre direct). */
function simpleImageHandler(fn: (p: string) => Promise<{ path: string; ext: string }>, outBase: string) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const { files } = await readMultipart(req);
    const inputs = files.map((f) => f.path);
    try {
      const file = singleImage(files);
      const { path, ext } = await fn(file.path);
      await safeUnlink(...inputs);
      return await sendFileAndCleanup(reply, path, `${outBase}.${ext}`, mimeFor(ext));
    } catch (err) { await safeUnlink(...inputs); throw err; }
  };
}

export const imgGrayscaleHandler = simpleImageHandler(grayscaleImage, 'noir-et-blanc');
export const imgSepiaHandler = simpleImageHandler(sepiaImage, 'sepia');
export const imgInvertHandler = simpleImageHandler(invertImage, 'negatif');
export const imgNormalizeHandler = simpleImageHandler(normalizeImage, 'normalise');

export async function imgThresholdHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await thresholdImage(file.path, toInt(pick(fields, req.query, 'threshold')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `seuil.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgTintHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await tintImage(file.path, pick(fields, req.query, 'color'));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `teinte.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgAdjustHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await adjustImage(file.path, {
      brightness: toFloat(pick(fields, req.query, 'brightness')),
      saturation: toFloat(pick(fields, req.query, 'saturation')),
      hue: toFloat(pick(fields, req.query, 'hue')),
      contrast: toFloat(pick(fields, req.query, 'contrast')),
      gamma: toFloat(pick(fields, req.query, 'gamma')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `ajuste.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

// ───────────────────────── Image (lots B/C/D : effets, géométrie, canaux) ─────────────────────────

export async function imgBlurHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await blurImage(file.path, toFloat(pick(fields, req.query, 'sigma')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `flou.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgSharpenHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await sharpenImage(file.path, toFloat(pick(fields, req.query, 'sigma')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `nettete.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgMedianHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await medianImage(file.path, toInt(pick(fields, req.query, 'size')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `median.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgPixelateHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await pixelateImage(file.path, toInt(pick(fields, req.query, 'blocks')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `pixelise.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgBlurRegionHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await blurRegionImage(file.path, {
      x: toInt(pick(fields, req.query, 'x')),
      y: toInt(pick(fields, req.query, 'y')),
      w: toInt(pick(fields, req.query, 'w')),
      h: toInt(pick(fields, req.query, 'h')),
      sigma: toFloat(pick(fields, req.query, 'sigma')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `flou-zone.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgMirrorHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await mirrorImage(file.path, pick(fields, req.query, 'dir'));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `miroir.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgBorderHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await borderImage(file.path, {
      width: toInt(pick(fields, req.query, 'width')),
      color: pick(fields, req.query, 'color'),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `bordure.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgRoundedHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await roundedCornersImage(file.path, toInt(pick(fields, req.query, 'radius')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `coins-arrondis.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export const imgTrimHandler = simpleImageHandler(trimImage, 'bords-rognes');

export async function imgFlattenTransparencyHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await flattenTransparencyImage(file.path, pick(fields, req.query, 'color'));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `fond-aplati.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgExtractChannelHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await extractChannelImage(file.path, pick(fields, req.query, 'channel'));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `canal.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgReplaceColorHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await replaceColorImage(file.path, {
      from: pick(fields, req.query, 'from'),
      to: pick(fields, req.query, 'to'),
      tolerance: toInt(pick(fields, req.query, 'tolerance')),
      transparent: truthy(pick(fields, req.query, 'transparent')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `couleur-remplacee.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

// ───────────────────────── Image (lots E/F/G : dérivés, montage, analyse) ─────────────────────────

/** 1 image → un fichier de sortie fixe (ZIP, PNG, TXT…). */
function imageToFixedHandler(fn: (p: string) => Promise<string>, name: string, mime: string) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const { files } = await readMultipart(req);
    const inputs = files.map((f) => f.path);
    try {
      const file = singleImage(files);
      const out = await fn(file.path);
      await safeUnlink(...inputs);
      return await sendFileAndCleanup(reply, out, name, mime);
    } catch (err) { await safeUnlink(...inputs); throw err; }
  };
}

export const imgFaviconHandler = imageToFixedHandler(faviconZip, 'favicon.zip', 'application/zip');
export const imgAppIconsHandler = imageToFixedHandler(appIconsZip, 'app-icons.zip', 'application/zip');
export const imgSocialHandler = imageToFixedHandler(socialCropsZip, 'reseaux-sociaux.zip', 'application/zip');
export const imgLqipHandler = imageToFixedHandler(lqipText, 'lqip.txt', 'text/plain; charset=utf-8');
export const imgOptimizeHandler = simpleImageHandler(optimizeImage, 'optimise');

const JSON_CT = 'application/json; charset=utf-8';

/** Outil « information » sur 1 image : calcule des données et répond en JSON. */
function imageToJsonHandler<T>(fn: (p: string) => Promise<T>) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const { files } = await readMultipart(req);
    const inputs = files.map((f) => f.path);
    try {
      const file = singleImage(files);
      const data = await fn(file.path);
      await safeUnlink(...inputs);
      return reply.type(JSON_CT).send(data as object);
    } catch (err) { await safeUnlink(...inputs); throw err; }
  };
}

export const imgPaletteHandler = imageToJsonHandler(paletteColors);
export const imgHistogramHandler = imageToJsonHandler(histogramDataUri);

export async function imgBase64Handler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const data = await toBase64Data(file.path, file.mimetype);
    await safeUnlink(...inputs);
    return reply.type(JSON_CT).send(data);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgDaltonismHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const file = singleImage(files);
    const { path, ext } = await daltonismImage(file.path, pick(fields, req.query, 'type'));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `daltonisme.${ext}`, mimeFor(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgContactSheetHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length < 1) throw new AppError('Au moins une image requise.', 400);
    for (const f of files) if (!f.mimetype.startsWith('image/')) throw new AppError(`Fichier non-image : ${f.originalName}`, 415);
    const out = await contactSheet(inputs, { cols: toInt(pick(fields, req.query, 'cols')), thumb: toInt(pick(fields, req.query, 'thumb')) });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'planche-contact.png', 'image/png');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function imgSpriteHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length < 1) throw new AppError('Au moins une image requise.', 400);
    for (const f of files) if (!f.mimetype.startsWith('image/')) throw new AppError(`Fichier non-image : ${f.originalName}`, 415);
    const out = await spriteSheet(inputs, { size: toInt(pick(fields, req.query, 'size')) });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'sprite.zip', 'application/zip');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}
