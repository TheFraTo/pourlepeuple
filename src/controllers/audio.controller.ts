import type { FastifyRequest, FastifyReply } from 'fastify';
import { readMultipart } from '../utils/multipart.js';
import { sendFileAndCleanup } from '../utils/respond.js';
import { safeUnlink } from '../utils/tmp.js';
import { pick, toInt } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import { convertAudio, compressAudio, extractAudio } from '../services/audio/audio.service.js';

export async function audioConvertHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier audio requis.', 400);
    const { path, ext, mime } = await convertAudio(files[0]!.path, pick(fields, req.query, 'format') ?? 'mp3');
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `audio.${ext}`, mime);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function audioCompressHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier audio requis.', 400);
    const { path, ext, mime } = await compressAudio(files[0]!.path, toInt(pick(fields, req.query, 'bitrate')));
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `audio-compresse.${ext}`, mime);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function audioExtractHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier vidéo requis.', 400);
    const { path, ext, mime } = await extractAudio(files[0]!.path, pick(fields, req.query, 'format') ?? 'mp3');
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `audio.${ext}`, mime);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}
