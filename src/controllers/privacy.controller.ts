import type { FastifyRequest, FastifyReply } from 'fastify';
import { readMultipart, readFieldsOnly, type SavedFile } from '../utils/multipart.js';
import { sendFileAndCleanup } from '../utils/respond.js';
import { safeUnlink } from '../utils/tmp.js';
import { pick, toInt } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import {
  stripExifImage, readExifData, hashFileData, detectFileTypeData, generatePasswords, redactImage,
} from '../services/privacy/privacy.service.js';

const IMG_MIME: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', tiff: 'image/tiff', avif: 'image/avif', gif: 'image/gif',
};
const imgMime = (e: string): string => IMG_MIME[e] ?? 'application/octet-stream';
const JSON_CT = 'application/json; charset=utf-8';

function oneImage(files: SavedFile[]): SavedFile {
  if (files.length !== 1) throw new AppError('Cet outil attend exactement 1 image.', 400);
  const f = files[0]!;
  if (!f.mimetype.startsWith('image/')) throw new AppError(`Fichier non-image rejeté : ${f.originalName}`, 415);
  return f;
}

export async function stripExifHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const f = oneImage(files);
    const { path, ext } = await stripExifImage(f.path);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `sans-metadonnees.${ext}`, imgMime(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function exifViewerHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const f = oneImage(files);
    const data = await readExifData(f.path);
    await safeUnlink(...inputs);
    return reply.type(JSON_CT).send(data);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function hashHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier requis.', 400);
    const data = await hashFileData(files[0]!.path, files[0]!.originalName);
    await safeUnlink(...inputs);
    return reply.type(JSON_CT).send(data);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function detectTypeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier requis.', 400);
    const data = await detectFileTypeData(files[0]!.path, files[0]!.originalName);
    await safeUnlink(...inputs);
    return reply.type(JSON_CT).send(data);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function passwordHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const fields = await readFieldsOnly(req);
  const data = generatePasswords({
    length: toInt(pick(fields, req.query, 'length')),
    count: toInt(pick(fields, req.query, 'count')),
    symbols: pick(fields, req.query, 'symbols') !== '0',
  });
  return reply.type(JSON_CT).send(data);
}

export async function redactHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    const f = oneImage(files);
    const regions = pick(fields, req.query, 'regions');
    if (!regions) throw new AppError('Paramètre "regions" requis (JSON [{"x":..,"y":..,"w":..,"h":..}]).', 400);
    const { path, ext } = await redactImage(f.path, regions);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `caviarde.${ext}`, imgMime(ext));
  } catch (err) { await safeUnlink(...inputs); throw err; }
}
