import FormData from 'form-data';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import type { FastifyInstance } from 'fastify';

/** Génère un PNG de test (couleur unie). */
export async function makePng(w = 64, h = 48): Promise<Buffer> {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 12, g: 34, b: 56 } } })
    .png()
    .toBuffer();
}

/** Génère un PDF de test avec `pages` pages. */
export async function makePdf(pages = 1): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) doc.addPage([200, 300]);
  return Buffer.from(await doc.save());
}

/** Génère un PDF contenant un formulaire avec un champ texte. */
export async function makePdfForm(fieldName = 'nom'): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  const tf = doc.getForm().createTextField(fieldName);
  tf.addToPage(page, { x: 40, y: 120, width: 200, height: 22 });
  return Buffer.from(await doc.save());
}

export interface FilePart {
  field: string;
  buffer: Buffer;
  filename: string;
  contentType: string;
}

/** POST multipart via app.inject (sans réseau). */
export function post(
  app: FastifyInstance,
  url: string,
  files: FilePart[],
  fields: Record<string, string | number> = {},
) {
  const form = new FormData();
  for (const f of files) {
    form.append(f.field, f.buffer, { filename: f.filename, contentType: f.contentType });
  }
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  return app.inject({ method: 'POST', url, payload: form, headers: form.getHeaders() });
}
