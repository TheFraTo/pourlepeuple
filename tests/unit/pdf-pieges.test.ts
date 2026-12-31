import { deflateSync } from 'node:zlib';
import { readdirSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { makePng } from '../helpers.js';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';
import {
  addBates, estPdfChiffre, fillPdfForm, mergePdfs, nUpPdf, refuserSiProtege, signPdfVisual, verifierPdfExploitable,
} from '../../src/services/pdf/apart.js';
import { comparePdfs } from '../../src/services/pdf/compare.service.js';

/** Un PDF de quelques kilo-octets peut demander des heures ou des gigaoctets à qui le lit. */
const pdf = async (objets: Array<string | Buffer>): Promise<string> => {
  const p = outputPath('piege.pdf');
  await writeFile(p, Buffer.concat([
    Buffer.from('%PDF-1.7\n'),
    ...objets.map((o, i) => Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(o), Buffer.from('\nendobj\n')])),
    Buffer.from('trailer\n<< /Root 1 0 R >>\n%%EOF\n'),
  ]));
  return p;
};
const flux = (dico: string, contenu: Buffer): Buffer => {
  const z = deflateSync(contenu, { level: 9 });
  return Buffer.concat([Buffer.from(`<< ${dico} /Filter /FlateDecode /Length ${z.length} >>\nstream\n`), z, Buffer.from('\nendstream')]);
};
const CATALOGUE = '<< /Type /Catalog /Pages 2 0 R >>';
/** Chaque étage cite deux fois le suivant : quarante étages font mille milliards de pages. */
const pagesSansFin = (): Promise<string> => pdf([
  CATALOGUE,
  ...Array.from({ length: 40 }, (_, i) => `<< /Type /Pages /Count 2 /Kids [${i + 3} 0 R ${i + 3} 0 R] >>`),
  '<< /Type /Page /MediaBox [0 0 9 9] >>',
]);
const indexSansFin = (): Promise<string> => pdf([
  CATALOGUE,
  '<< /Type /Pages /Count 0 /Kids [] >>',
  flux('/Type /XRef /Size 9 /W [1 2 1] /Index [0 4000000000] /Root 1 0 R', Buffer.alloc(16)),
]);
const image = async (): Promise<string> => {
  const p = outputPath('signature.png');
  await writeFile(p, await makePng(40, 20));
  return p;
};
const trop = { statusCode: 413 };
beforeAll(ensureDirs);

/** 2^15 pages en un kilo-octet : lisible, mais numéroter chaque page prend de longues secondes. */
const beaucoupDePages = (): Promise<string> => pdf([
  CATALOGUE,
  ...Array.from({ length: 15 }, (_, i) => `<< /Type /Pages /Count 2 /Kids [${i + 3} 0 R ${i + 3} 0 R] >>`),
  '<< /Type /Page /MediaBox [0 0 9 9] >>',
]);

/** Le plus long moment pendant lequel le site n'aurait répondu à personne, en millisecondes. */
const pireGel = async (f: () => Promise<unknown>): Promise<number> => {
  let pire = 0;
  let dernier = performance.now();
  const pouls = setInterval(() => { pire = Math.max(pire, performance.now() - dernier); dernier = performance.now(); }, 20);
  try { await f(); } finally { clearInterval(pouls); }
  return Math.max(pire, performance.now() - dernier);
};

describe('PDF piégés', () => {
  it.each([['pages sans fin', pagesSansFin], ['index sans fin', indexSansFin]])('%s : refus, sans figer le site', async (_nom, faire) => {
    const p = await faire();
    expect(await pireGel(() => expect(verifierPdfExploitable(p)).rejects.toMatchObject(trop))).toBeLessThan(1_000);
  }, 100_000);

  it('pages sans fin : refus rapide, sans attendre la limite de mémoire ou de durée', async () => {
    const p = await pagesSansFin();
    const debut = performance.now();
    await expect(verifierPdfExploitable(p)).rejects.toMatchObject(trop);
    expect(performance.now() - debut).toBeLessThan(5_000);
  }, 60_000);

  it('un travail très long sur un petit PDF ne fige pas le site', async () => {
    const p = await beaucoupDePages();
    expect(await pireGel(() => addBates(p, {} as never).catch(() => null))).toBeLessThan(1_000);
  }, 130_000);

  it('contenu énorme une fois décompressé, au chargement', async () => {
    const bombe = flux('/Type /ObjStm /N 0 /First 0', Buffer.alloc(50 * 1024 * 1024, ' '));
    const p = await pdf([CATALOGUE, '<< /Type /Pages /Count 0 /Kids [] >>', ...Array.from({ length: 60 }, () => bombe)]);
    expect(await pireGel(() => verifierPdfExploitable(p).catch(() => null))).toBeLessThan(1_000);
  }, 60_000);

  it('contenu énorme une fois décompressé, au moment de recopier les pages', async () => {
    const page = (i: number): string => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 9 9] /Contents ${i} 0 R >>`;
    const p = await pdf([
      CATALOGUE, `<< /Type /Pages /Count 20 /Kids [${Array.from({ length: 20 }, (_, i) => `${i + 4} 0 R`).join(' ')}] >>`,
      flux('', Buffer.alloc(20 * 1024 * 1024, ' ')), ...Array.from({ length: 20 }, () => page(3)),
    ]);
    expect(await pireGel(() => nUpPdf(p, 2).catch(() => null))).toBeLessThan(1_000);
  }, 130_000);

  it('les autres outils refusent aussi', async () => {
    const p = await indexSansFin();
    await expect(mergePdfs([p, p])).rejects.toMatchObject(trop);
    await expect(comparePdfs(p, p)).rejects.toMatchObject(trop);
    await expect(fillPdfForm(p, { a: 'b' }, false)).rejects.toMatchObject(trop);
    await expect(signPdfVisual(p, await image(), 'bottom-right', {})).rejects.toMatchObject(trop);
    await expect(refuserSiProtege(p)).rejects.toMatchObject(trop);
    await expect(estPdfChiffre(p)).rejects.toMatchObject(trop);
  }, 120_000);

  it('accepte un long document ordinaire', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3_000; i += 1) doc.addPage([595, 842]);
    const p = outputPath('long.pdf');
    await writeFile(p, await doc.save());
    expect((await PDFDocument.load(await readFile(await addBates(p, {} as never)))).getPageCount()).toBe(3_000);
  }, 60_000);

  it('aucun PDF reçu n’est ouvert dans le processus du site', () => {
    const dossier = 'src/services/pdf';
    const isoles = [...readFileSync(`${dossier}/apart.ts`, 'utf8').matchAll(/'([\w-]+\.service|load)'/g)].map((m) => `${m[1]}.ts`);
    // La sortie de Tesseract n'est pas un fichier reçu, et `verifierEnTetePdf` ne lit que 1 Ko.
    const permis = new Set([...isoles, 'ocr.service.ts', 'to-office.service.ts']);
    const interdits = isoles.filter((s) => s !== 'load.ts').map((s) => s.replace('.ts', '.js'));
    const fautes = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => {
      if (!f.endsWith('.ts') || f.endsWith('apart.ts') || permis.has(path.basename(f))) return false;
      const code = readFileSync(path.join('src', f), 'utf8');
      // `./x` désigne un service PDF depuis ce dossier, `pdf/x` depuis le reste du site.
      const prefixe = path.basename(path.dirname(f)) === 'pdf' ? './' : 'pdf/';
      return /PDFDocument\.load\(|\/load\.js'/.test(code) || interdits.some((s) => code.includes(`${prefixe}${s}'`));
    });
    expect(fautes).toEqual([]);
  });
});
