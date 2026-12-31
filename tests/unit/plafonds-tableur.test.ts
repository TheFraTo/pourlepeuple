import { beforeAll, describe, expect, it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';
import { ecrireZip } from '../../src/utils/zip.js';
import { csvToExcel, excelToJson, jsonToExcel } from '../../src/services/docs/sheet.service.js';

/**
 * Un tableur se charge entièrement en mémoire. Les refus doivent venir AVANT ce chargement :
 * chaque fichier ci-dessous est petit, et le délai court prouve qu'il n'a pas été ouvert.
 */
const RAPIDE = 20_000;
const fichier = async (nom: string, contenu: string): Promise<string> => {
  const p = outputPath(nom);
  await writeFile(p, contenu);
  return p;
};
const classeur = async (feuille: string): Promise<string> => {
  const p = outputPath('piege.xlsx');
  await ecrireZip([
    { nom: '[Content_Types].xml', donnees: Buffer.from('<Types/>') },
    { nom: 'xl/worksheets/sheet1.xml', donnees: Buffer.from(feuille) },
  ], p);
  return p;
};
/** Classeur minimal, mais qu'ExcelJS sait vraiment ouvrir. */
const vraiClasseur = async (feuille: string): Promise<string> => {
  const p = outputPath('feuille.xlsx');
  const ns = 'http://schemas.openxmlformats.org';
  await ecrireZip(Object.entries({
    '[Content_Types].xml': `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="F" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}/spreadsheetml/2006/main">${feuille}</worksheet>`,
  }).map(([nom, x]) => ({ nom, donnees: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>${x}`) })), p);
  return p;
};
const colonne = (i: number): string => (i >= 26 ? colonne(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const trop = { statusCode: 413 };
beforeAll(ensureDirs);

describe('plafonds des tableurs', () => {
  it('CSV : trop de cellules, même sur peu de lignes', async () => {
    await expect(csvToExcel(await fichier('large.csv', `${';'.repeat(600_000)}\n1;2`))).rejects.toMatchObject(trop);
  }, RAPIDE);

  it('CSV : trop de lignes', async () => {
    await expect(csvToExcel(await fichier('haut.csv', 'a\n'.repeat(100_002)))).rejects.toMatchObject(trop);
  }, RAPIDE);

  it('XLSX : trop de cellules', async () => {
    const p = await classeur(`<worksheet><sheetData><row>${'<c/>'.repeat(3_100_000)}</row></sheetData></worksheet>`);
    await expect(excelToJson(p)).rejects.toMatchObject(trop);
  }, 20_000);

  it('XLSX : contenu énorme une fois décompressé', async () => {
    await expect(excelToJson(await classeur(' '.repeat(110 * 1024 * 1024)))).rejects.toMatchObject(trop);
  }, 20_000);

  it.each([
    // Un seul de ces petits fichiers épuisait la mémoire ou figeait tout le site.
    ['une fusion qui couvre toute la feuille', '<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData><mergeCells count="1"><mergeCell ref="A1:XFD1048576"/></mergeCells>'],
    ['des cellules dans la dernière colonne', `<sheetData>${Array.from({ length: 8_000 }, (_, i) => `<row r="${i + 1}"><c r="XFD${i + 1}"><v>1</v></c></row>`).join('')}</sheetData>`],
  ])('XLSX : %s ne bloque pas le site', async (_nom, contenu) => {
    const p = await vraiClasseur(contenu);
    let battements = 0;
    const t = setInterval(() => { battements += 1; }, 50);
    const debut = Date.now();
    await expect(excelToJson(p)).rejects.toMatchObject(trop);
    clearInterval(t);
    // Le site répond pendant tout le traitement : au moins la moitié des battements attendus.
    expect(battements).toBeGreaterThan((Date.now() - debut) / 100);
  }, 130_000);

  it('XLSX : résultat JSON démesuré', async () => {
    const entetes = Array.from({ length: 1_000 }, (_, i) => `<c r="${colonne(i)}1" t="inlineStr"><is><t>${'x'.repeat(2_000)}${i}</t></is></c>`).join('');
    const lignes = Array.from({ length: 200 }, (_, l) => `<row r="${l + 2}">${Array.from({ length: 1_000 }, (_v, i) => `<c r="${colonne(i)}${l + 2}"><v>1</v></c>`).join('')}</row>`).join('');
    await expect(excelToJson(await vraiClasseur(`<sheetData><row r="1">${entetes}</row>${lignes}</sheetData>`))).rejects.toMatchObject(trop);
  }, 130_000);

  it('CSV : trop de lignes terminées par un retour chariot seul', async () => {
    await expect(csvToExcel(await fichier('cr.csv', 'a\r'.repeat(100_002)))).rejects.toMatchObject(trop);
  }, 20_000);

  it('JSON : chaque objet apporte sa propre colonne', async () => {
    const objets = Array.from({ length: 2_000 }, (_, i) => ({ [`c${i}`]: 1 }));
    await expect(jsonToExcel(await fichier('colonnes.json', JSON.stringify(objets)))).rejects.toMatchObject(trop);
  }, RAPIDE);

  it('JSON : refusé avant d’être lu en entier', async () => {
    await expect(jsonToExcel(await fichier('vides.json', `[${'{},'.repeat(2_100_000)}{}]`))).rejects.toMatchObject(trop);
  }, RAPIDE);

  it('XLSX : annuaire ZIP64, que notre contrôle et ExcelJS liraient différemment', async () => {
    const p = await vraiClasseur('<sheetData/>');
    const o = await readFile(p);
    o.writeUInt16LE(0xffff, o.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])) + 4);
    await writeFile(p, o);
    await expect(excelToJson(p)).rejects.toMatchObject({ statusCode: 422 });
  }, 20_000);

  it('laisse passer un tableur ordinaire', async () => {
    const lignes = Array.from({ length: 500 }, (_, i) => ({ nom: `n${i}`, valeur: i }));
    const xlsx = await jsonToExcel(await fichier('ok.json', JSON.stringify(lignes)));
    const json = JSON.parse(await readFile(await excelToJson(xlsx), 'utf8'));
    expect(json).toEqual(lignes);
  });

  it('XLSX : ExcelJS lit exactement l’archive qui a été contrôlée', async () => {
    const p = await vraiClasseur('<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>nom</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>vu</t></is></c></row></sheetData>');
    const octets = await readFile(p);
    // Taille d'annuaire fausse : ExcelJS décalerait toutes ses lectures, et lirait un autre annuaire.
    const fin = octets.lastIndexOf('PK\x05\x06', undefined, 'latin1');
    octets.writeUInt32LE(octets.readUInt32LE(fin + 12) - 7, fin + 12);
    await writeFile(p, octets);
    expect(JSON.parse(await readFile(await excelToJson(p), 'utf8'))).toEqual([{ nom: 'vu' }]);
  }, 20_000);
});
