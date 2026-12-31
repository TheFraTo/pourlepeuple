import type { FastifyRequest, FastifyReply } from 'fastify';
import { readMultipart, readFieldsOnly } from '../utils/multipart.js';
import { sendFileAndCleanup } from '../utils/respond.js';
import { safeUnlink } from '../utils/tmp.js';
import { pick, toInt } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import { generateQr, generateBarcode, readQrFromImage } from '../services/qr/qr.service.js';

export async function generateQrHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const fields = await readFieldsOnly(req);
  const text = pick(fields, req.query, 'text');
  if (!text) throw new AppError('Texte ou URL requis.', 400);
  const out = await generateQr(text, {
    fg: pick(fields, req.query, 'fg'),
    bg: pick(fields, req.query, 'bg'),
    size: toInt(pick(fields, req.query, 'size')),
    margin: toInt(pick(fields, req.query, 'margin')),
  });
  return sendFileAndCleanup(reply, out, 'qrcode.png', 'image/png');
}

export async function generateBarcodeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const fields = await readFieldsOnly(req);
  const text = pick(fields, req.query, 'text');
  if (!text) throw new AppError('Texte ou numéro requis.', 400);
  const out = await generateBarcode(text, pick(fields, req.query, 'type') ?? 'code128', {
    scale: toInt(pick(fields, req.query, 'scale')),
    height: toInt(pick(fields, req.query, 'height')),
  });
  return sendFileAndCleanup(reply, out, 'code-barres.png', 'image/png');
}

export async function readQrHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1 || !files[0]!.mimetype.startsWith('image/')) {
      throw new AppError('Une image contenant un QR code est requise.', 415);
    }
    const { content } = await readQrFromImage(files[0]!.path);
    await safeUnlink(...inputs);
    return reply.type('application/json; charset=utf-8').send({ content });
  } catch (err) { await safeUnlink(...inputs); throw err; }
}
