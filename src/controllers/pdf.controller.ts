import type { FastifyRequest, FastifyReply } from 'fastify';
import { readMultipart, readFieldsOnly, type SavedFile } from '../utils/multipart.js';
import { sendFileAndCleanup } from '../utils/respond.js';
import { safeUnlink } from '../utils/tmp.js';
import { pick, toInt, toFloat } from '../utils/parse.js';
import { AppError } from '../utils/errors.js';
import {
  mergePdfs, splitPdf, rotatePdf, cropPdf, addPageNumbers, watermarkPdf, organizePdf, splitAllPdf,
  fillPdfForm, signPdfVisual, reversePdf,
  evenOddPdf, duplicatePdf, addBlankPage, insertPdf,
  stripPdfMetadata, flattenPdf, nUpPdf, bookletPdf, addHeaderFooter, addBates, attachToPdf,
} from '../services/pdf/apart.js';
import { compressPdf } from '../services/pdf/compress.service.js';
import { imagesToPdf } from '../services/pdf/from-images.service.js';
import { pdfToImages } from '../services/pdf/to-images.service.js';
import { toPdfA } from '../services/pdf/pdfa.service.js';
import { repairPdf } from '../services/pdf/repair.service.js';
import { protectPdf } from '../services/pdf/protect.service.js';
import { unlockPdf } from '../services/pdf/unlock.service.js';
import { officeToPdf } from '../services/pdf/office-to-pdf.service.js';
import { ocrToPdf } from '../services/pdf/ocr.service.js';
import { comparePdfs } from '../services/pdf/compare.service.js';
import { pdfToOffice } from '../services/pdf/to-office.service.js';
import { pdfToPptx } from '../services/pdf/to-pptx.service.js';
import { htmlToPdf } from '../services/web/html.service.js';
import { extractPdfText, pdfToMarkdown } from '../services/pdf/text.service.js';

const PDF = 'application/pdf';

function assertPdf(files: SavedFile[]): void {
  for (const f of files) {
    const okMime = f.mimetype === 'application/pdf' || f.mimetype === 'application/octet-stream';
    const okExt = f.originalName.toLowerCase().endsWith('.pdf');
    if (!okMime && !okExt) throw new AppError(`Fichier non-PDF rejeté : ${f.originalName}`, 415);
  }
}

function onePdf(files: SavedFile[]): void {
  if (files.length !== 1) throw new AppError('Cet outil attend exactement 1 fichier PDF.', 400);
  assertPdf(files);
}

export async function mergeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length < 2) throw new AppError('La fusion nécessite au moins 2 fichiers PDF.', 400);
    assertPdf(files);
    const out = await mergePdfs(inputs);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'fusion.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function splitHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const ranges = pick(fields, req.query, 'ranges');
    if (!ranges) throw new AppError('Paramètre "ranges" requis (ex : "1-3,5,8-").', 400);
    const out = await splitPdf(inputs[0]!, ranges);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'extrait.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function compressHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const profile = pick(fields, req.query, 'profile') ?? 'ebook';
    const out = await compressPdf(inputs[0]!, profile);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'compresse.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function rotateHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const angle = toInt(pick(fields, req.query, 'angle')) ?? 90;
    const ranges = pick(fields, req.query, 'ranges');
    const out = await rotatePdf(inputs[0]!, angle, ranges);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'pivote.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function cropPdfHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await cropPdf(inputs[0]!, {
      top: toInt(pick(fields, req.query, 'top')) ?? 0,
      right: toInt(pick(fields, req.query, 'right')) ?? 0,
      bottom: toInt(pick(fields, req.query, 'bottom')) ?? 0,
      left: toInt(pick(fields, req.query, 'left')) ?? 0,
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'rogne.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function pageNumbersHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await addPageNumbers(inputs[0]!, {
      position: pick(fields, req.query, 'position'),
      startFrom: toInt(pick(fields, req.query, 'startFrom')),
      size: toInt(pick(fields, req.query, 'size')),
      format: pick(fields, req.query, 'format'),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'numerote.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function watermarkPdfHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await watermarkPdf(inputs[0]!, {
      text: pick(fields, req.query, 'text') ?? '',
      opacity: toFloat(pick(fields, req.query, 'opacity')),
      size: toInt(pick(fields, req.query, 'size')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'filigrane.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function organizeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const order = pick(fields, req.query, 'order');
    if (!order) throw new AppError('Paramètre "order" requis (ex. "3,1,2").', 400);
    const out = await organizePdf(inputs[0]!, order);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'organise.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function fromImagesHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length < 1) throw new AppError('Au moins une image requise.', 400);
    for (const f of files) {
      if (!f.mimetype.startsWith('image/')) throw new AppError(`Fichier non-image rejeté : ${f.originalName}`, 415);
    }
    const out = await imagesToPdf(inputs);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'images.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function splitAllHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await splitAllPdf(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'pages.zip', 'application/zip');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function toImagesHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await pdfToImages(inputs[0]!, {
      dpi: toInt(pick(fields, req.query, 'dpi')),
      quality: toInt(pick(fields, req.query, 'quality')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'images.zip', 'application/zip');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function toPptxHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await pdfToPptx(inputs[0]!, { dpi: toInt(pick(fields, req.query, 'dpi')) });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(
      reply, out, 'presentation.pptx',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function pdfaHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await toPdfA(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'pdfa.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function repairHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await repairPdf(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'repare.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function protectHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const password = pick(fields, req.query, 'password') ?? '';
    const out = await protectPdf(inputs[0]!, password);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'protege.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function unlockHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const password = pick(fields, req.query, 'password');
    const out = await unlockPdf(inputs[0]!, password);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'deverrouille.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function fromOfficeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Cet outil attend exactement 1 fichier bureautique.', 400);
    const out = await officeToPdf(files[0]!.path, files[0]!.originalName);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'converti.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function ocrHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 1) throw new AppError('Cet outil attend exactement 1 fichier (image ou PDF).', 400);
    const lang = pick(fields, req.query, 'lang') ?? 'eng';
    const out = await ocrToPdf(files[0]!.path, files[0]!.mimetype, lang);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'ocr.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function compareHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 2) throw new AppError('La comparaison attend exactement 2 fichiers PDF.', 400);
    assertPdf(files);
    const out = await comparePdfs(inputs[0]!, inputs[1]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'comparaison.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function toOfficeHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const format = pick(fields, req.query, 'format') ?? 'docx';
    const result = await pdfToOffice(inputs[0]!, format);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, result.path, `converti.${result.ext}`, result.mime);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function htmlToPdfHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const fields = await readFieldsOnly(req);
  const url = pick(fields, req.query, 'url');
  if (!url) throw new AppError('Paramètre "url" requis.', 400);
  const out = await htmlToPdf(url);
  return sendFileAndCleanup(reply, out, 'page.pdf', PDF);
}

export async function fillFormHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const raw = pick(fields, req.query, 'fields');
    if (!raw) throw new AppError('Paramètre "fields" requis (JSON {nom: valeur}).', 400);
    let values: unknown;
    try { values = JSON.parse(raw); } catch { throw new AppError('"fields" doit être un JSON valide.', 400); }
    if (typeof values !== 'object' || values === null || Array.isArray(values)) {
      throw new AppError('"fields" doit être un objet JSON {nom: valeur}.', 400);
    }
    const flatten = ['1', 'true', 'on', 'oui', 'yes'].includes(String(pick(fields, req.query, 'flatten') ?? '').toLowerCase());
    const out = await fillPdfForm(inputs[0]!, values as Record<string, string | number | boolean>, flatten);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'formulaire.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function signHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 2) throw new AppError("Joignez exactement 2 fichiers : le PDF et l'image de signature.", 400);
    const pdf = files.find((f) => f.mimetype === 'application/pdf' || f.originalName.toLowerCase().endsWith('.pdf'));
    const sig = files.find((f) => f !== pdf && f.mimetype.startsWith('image/'));
    if (!pdf || !sig) throw new AppError('Il faut 1 PDF + 1 image (PNG/JPG) de signature.', 400);
    const out = await signPdfVisual(pdf.path, sig.path, {
      page: toInt(pick(fields, req.query, 'page')),
      position: pick(fields, req.query, 'position'),
      width: toInt(pick(fields, req.query, 'width')),
      date: ['1', 'true', 'oui', 'on'].includes(String(pick(fields, req.query, 'date') ?? '').toLowerCase()),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'signe.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

// ───────────────────────── PDF (pdf-lib) ─────────────────────────

export async function reverseHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await reversePdf(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'inverse.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function evenOddHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const which = (pick(fields, req.query, 'which') ?? 'odd') === 'even' ? 'even' : 'odd';
    const out = await evenOddPdf(inputs[0]!, which);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, which === 'odd' ? 'impaires.pdf' : 'paires.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function duplicatePagesHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const times = toInt(pick(fields, req.query, 'times')) ?? 2;
    const out = await duplicatePdf(inputs[0]!, times);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'duplique.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function addBlankHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const position = toInt(pick(fields, req.query, 'position'));
    const out = await addBlankPage(inputs[0]!, position);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'avec-page-blanche.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function insertPdfHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 2) throw new AppError('Joignez exactement 2 PDF : le document de base, puis le PDF à insérer.', 400);
    assertPdf(files);
    const afterPage = toInt(pick(fields, req.query, 'afterPage')) ?? 0;
    const out = await insertPdf(inputs[0]!, inputs[1]!, afterPage);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'insere.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function stripMetaHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await stripPdfMetadata(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'sans-metadonnees.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function flattenHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await flattenPdf(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'aplati.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

// ───────────────────────── PDF (imposition + tampons) ─────────────────────────

export async function nUpHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const n = toInt(pick(fields, req.query, 'n')) ?? 2;
    const out = await nUpPdf(inputs[0]!, n);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'pages-par-feuille.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function bookletHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await bookletPdf(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'livret.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function headerFooterHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await addHeaderFooter(inputs[0]!, {
      header: pick(fields, req.query, 'header'),
      footer: pick(fields, req.query, 'footer'),
      size: toInt(pick(fields, req.query, 'size')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'entete-pied.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function batesHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files, fields } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await addBates(inputs[0]!, {
      prefix: pick(fields, req.query, 'prefix'),
      start: toInt(pick(fields, req.query, 'start')),
      digits: toInt(pick(fields, req.query, 'digits')),
      size: toInt(pick(fields, req.query, 'size')),
    });
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'bates.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

// ───────────────────────── PDF (texte + pièce jointe) ─────────────────────────

export async function extractTextHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await extractPdfText(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'texte.txt', 'text/plain; charset=utf-8');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function toMarkdownHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    onePdf(files);
    const out = await pdfToMarkdown(inputs[0]!);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'document.md', 'text/markdown; charset=utf-8');
  } catch (err) { await safeUnlink(...inputs); throw err; }
}

export async function attachHandler(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const { files } = await readMultipart(req);
  const inputs = files.map((f) => f.path);
  try {
    if (files.length !== 2) throw new AppError('Joignez exactement 2 fichiers : le PDF et le fichier à joindre.', 400);
    const pdf = files.find((f) => f.mimetype === 'application/pdf' || f.originalName.toLowerCase().endsWith('.pdf'));
    const att = files.find((f) => f !== pdf);
    if (!pdf || !att) throw new AppError('Il faut 1 PDF + 1 fichier à joindre.', 400);
    const out = await attachToPdf(pdf.path, att.path, att.originalName);
    await safeUnlink(...inputs);
    return await sendFileAndCleanup(reply, out, 'avec-piece-jointe.pdf', PDF);
  } catch (err) { await safeUnlink(...inputs); throw err; }
}
