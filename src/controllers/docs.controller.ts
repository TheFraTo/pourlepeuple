import type { FastifyRequest, FastifyReply } from 'fastify';
import { readMultipart } from '../utils/multipart.js';
import { sendFileAndCleanup } from '../utils/respond.js';
import { safeUnlink } from '../utils/tmp.js';
import { pick } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import { mdToPdf, mdToDocx, mdToEpub, mdToHtml, convertDocument } from '../services/docs/pandoc.service.js';
import { csvToExcel, excelToJson, jsonToExcel } from '../services/docs/sheet.service.js';
import { countTextData, changeCaseText, diffTexts } from '../services/docs/text.service.js';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TXT = 'text/plain; charset=utf-8';
const EXT_MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', docx: DOCX, odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf', epub: 'application/epub+zip', md: TXT, txt: TXT,
};

/** 1 fichier → un fichier de sortie fixe. */
function fileToFixed(fn: (p: string) => Promise<string>, name: string, mime: string) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const { files } = await readMultipart(req);
    const inputs = files.map((f) => f.path);
    try {
      if (files.length !== 1) throw new AppError('Un fichier requis.', 400);
      const out = await fn(files[0]!.path);
      await safeUnlink(...inputs);
      return await sendFileAndCleanup(reply, out, name, mime);
    } catch (err) { await safeUnlink(...inputs); throw err; }
  };
}

export const mdToPdfHandler = fileToFixed(mdToPdf, 'document.pdf', 'application/pdf');
export const mdToDocxHandler = fileToFixed(mdToDocx, 'document.docx', DOCX);
export const mdToEpubHandler = fileToFixed(mdToEpub, 'document.epub', 'application/epub+zip');
export const mdToHtmlHandler = fileToFixed(mdToHtml, 'document.html', 'text/html; charset=utf-8');
export const csvToExcelHandler = fileToFixed(csvToExcel, 'tableur.xlsx', XLSX);
export const excelToJsonHandler = fileToFixed(excelToJson, 'donnees.json', 'application/json; charset=utf-8');
export const jsonToExcelHandler = fileToFixed(jsonToExcel, 'tableur.xlsx', XLSX);

export async function countHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier requis.', 400);
    const data = await countTextData(files[0]!.path);
    await safeUnlink(...inputs);
    return reply.type('application/json; charset=utf-8').send(data);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function convertHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier requis.', 400);
    const target = pick(fields, req.query, 'target') ?? 'html';
    const { path, ext } = await convertDocument(files[0]!.path, target);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, path, `document.${ext}`, EXT_MIME[ext] ?? 'application/octet-stream');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function caseHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Un fichier requis.', 400);
    const out = await changeCaseText(files[0]!.path, pick(fields, req.query, 'mode') ?? 'upper');
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'texte.txt', TXT);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function diffHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 2) throw new AppError('Joignez exactement 2 fichiers texte.', 400);
    const out = await diffTexts(files[0]!.path, files[1]!.path);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'diff.txt', TXT);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}
