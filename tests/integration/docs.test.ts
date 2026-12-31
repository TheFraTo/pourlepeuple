import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { buildApp } from '../../src/app.js';
import { post } from '../helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app.close(); });

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const txt = (s: string, name = 'a.txt', ct = 'text/plain', field = 'file') => ({ field, buffer: Buffer.from(s, 'utf8'), filename: name, contentType: ct });

describe('Documents & texte', () => {
  it('md-to-html (ou 503 si pandoc absent)', async () => {
    const res = await post(app, '/api/documents/md-to-html', [txt('# Titre\n\nUn **paragraphe**.', 'a.md')]);
    expect([200, 503]).toContain(res.statusCode);
  }, 60_000);

  it('md-to-docx (ou 503)', async () => {
    const res = await post(app, '/api/documents/md-to-docx', [txt('# Titre', 'a.md')]);
    expect([200, 503]).toContain(res.statusCode);
  }, 60_000);

  it('csv-to-excel → xlsx (ZIP)', async () => {
    const res = await post(app, '/api/documents/csv-to-excel', [txt('nom,age\nAlice,30\nBob,25', 'a.csv', 'text/csv')]);
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload[0]).toBe(0x50);
  });

  it('excel-to-json (round-trip)', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('S');
    ws.addRow(['nom', 'age']);
    ws.addRow(['Alice', 30]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const res = await post(app, '/api/documents/excel-to-json', [{ field: 'file', buffer: buf, filename: 'a.xlsx', contentType: XLSX }]);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Alice');
  });

  it('json-to-excel → xlsx', async () => {
    const res = await post(app, '/api/documents/json-to-excel', [txt('[{"nom":"Alice","age":30}]', 'a.json', 'application/json')]);
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload[0]).toBe(0x50);
  });

  it('count → statistiques (JSON)', async () => {
    const res = await post(app, '/api/documents/count', [txt('un deux trois\nquatre cinq')]);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    const j = res.json();
    expect(j.words).toBe(5);
    expect(j.lines).toBe(2);
  });

  it('case → MAJUSCULES', async () => {
    const res = await post(app, '/api/documents/case', [txt('bonjour le peuple')], { mode: 'upper' });
    expect(res.statusCode).toBe(200);
    expect(res.body.trim()).toBe('BONJOUR LE PEUPLE');
  });

  it('diff (2 textes) → différences', async () => {
    const res = await post(app, '/api/documents/diff', [txt('a\nb\nc', 'a.txt', 'text/plain', 'files'), txt('a\nx\nc', 'b.txt', 'text/plain', 'files')]);
    expect(res.statusCode).toBe(200);
    // Le rapport porte désormais le NUMÉRO de ligne — un outil de comparaison doit dire où,
    // pas seulement quoi. On vérifie donc la substance sans se coupler au format exact :
    // « b » retiré, « x » ajouté.
    expect(res.body).toMatch(/\+ \d+: x/);
    expect(res.body).toMatch(/- \d+: b/);
  });

  it('diff avec 1 fichier → 400', async () => {
    const res = await post(app, '/api/documents/diff', [txt('a', 'a.txt', 'text/plain', 'files')]);
    expect(res.statusCode).toBe(400);
  });
});
