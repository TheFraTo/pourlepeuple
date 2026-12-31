import { beforeAll, describe, expect, it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { ecrireZip } from '../../src/utils/zip.js';
import { ensureDirs, outputPath } from '../../src/utils/tmp.js';
import { officeToPdf } from '../../src/services/pdf/office-to-pdf.service.js';
import { extractPdfText } from '../../src/services/pdf/text.service.js';
import { makePng } from '../helpers.js';
import { bureautiqueIsolable } from '../../src/utils/isolation.js';
import { sans } from '../programmes.js';

await ensureDirs();
const isolable = !sans.libreoffice && await bureautiqueIsolable();

/**
 * Un document peut citer un fichier par son chemin. LibreOffice irait le lire sur notre serveur
 * et l'incorporerait au PDF rendu au visiteur : il ne doit suivre aucun lien.
 */
async function docx(image: { lien: string } | { octets: Buffer }): Promise<string> {
  const externe = 'lien' in image;
  const cible = externe ? `Target="${image.lien}" TargetMode="External"` : 'Target="media/i.png"';
  const x = (s: string): Buffer => Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>${s}`);
  const type = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const p = outputPath('lien.docx');
  await ecrireZip([
    { nom: '[Content_Types].xml', donnees: x('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
    { nom: '_rels/.rels', donnees: x(`<Relationships xmlns="${rels}"><Relationship Id="r1" Type="${type}/officeDocument" Target="word/document.xml"/></Relationships>`) },
    { nom: 'word/_rels/document.xml.rels', donnees: x(`<Relationships xmlns="${rels}"><Relationship Id="rId5" Type="${type}/image" ${cible}/></Relationships>`) },
    ...('octets' in image ? [{ nom: 'word/media/i.png', donnees: image.octets }] : []),
    { nom: 'word/document.xml', donnees: x(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${type}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body><w:p><w:r><w:t>Bonjour</w:t></w:r><w:r><w:drawing><wp:inline><wp:extent cx="1800000" cy="1800000"/><wp:docPr id="1" name="i"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="i"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip ${externe ? 'r:link' : 'r:embed'}="rId5"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1800000" cy="1800000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:body></w:document>`) },
  ], p);
  return p;
}

/** Largeurs des images incorporées dans un PDF. */
async function largeursImages(pdf: string): Promise<number[]> {
  const doc = await PDFDocument.load(await readFile(pdf));
  return doc.context.enumerateIndirectObjects()
    .map(([, o]) => (o instanceof PDFRawStream ? o.dict : null))
    .filter((d): d is PDFDict => d?.get(PDFName.of('Subtype')) === PDFName.of('Image'))
    .map((d) => Number(String(d.get(PDFName.of('Width')))));
}

describe.skipIf(sans.libreoffice)('LibreOffice ne suit pas les liens d’un document', { timeout: 200_000 }, () => {
  let png: Buffer;
  let chemin: string;
  beforeAll(async () => {
    await ensureDirs();
    png = await makePng(37, 37);
    chemin = outputPath('secret.png');
    await writeFile(chemin, png);
  });

  it('n’incorpore pas une image désignée par son chemin', async () => {
    const p = await docx({ lien: pathToFileURL(chemin).href });
    expect(await largeursImages(await officeToPdf(p, 'a.docx'))).not.toContain(37);
  });

  it('n’incorpore pas un texte lié', async () => {
    const secret = outputPath('secret.txt');
    await writeFile(secret, 'MOT-SECRET-42');
    const p = outputPath('lien.fodt');
    await writeFile(p, `<?xml version="1.0" encoding="UTF-8"?><office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text"><office:body><office:text><text:p>Bonjour</text:p><text:section text:name="s"><text:section-source xlink:type="simple" xlink:href="${pathToFileURL(secret).href}" text:filter-name="Text"/><text:p>vide</text:p></text:section></office:text></office:body></office:document>`);
    const texte = await readFile(await extractPdfText(await officeToPdf(p, 'a.odt')), 'utf8');
    expect(texte).toContain('Bonjour');
    expect(texte).not.toContain('SECRET');
  });

  // Ces formes échappent au profil : seule l'enveloppe bubblewrap les arrête, donc sous Linux.
  it.skipIf(!isolable).each([
    ['HTML renommé en .doc', 'a.doc', (u: string) => `<html><body background="${u}"><p>Bonjour</p><img src="${u}"></body></html>`],
    ['RTF', 'a.rtf', (u: string) => `{\\rtf1 Bonjour {\\field{\\*\\fldinst INCLUDEPICTURE "${u}" }}}`],
    ['fond de page ODT', 'a.odt', (u: string) => `<?xml version="1.0" encoding="UTF-8"?><office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text"><office:automatic-styles><style:style style:name="P1" style:family="paragraph"><style:paragraph-properties><style:background-image xlink:type="simple" xlink:href="${u}"/></style:paragraph-properties></style:style></office:automatic-styles><office:body><office:text><text:p text:style-name="P1">Bonjour</text:p></office:text></office:body></office:document>`],
  ])('n’incorpore pas une image citée par un %s', async (_nom, nom, contenu) => {
    const p = outputPath(nom);
    await writeFile(p, contenu(pathToFileURL(chemin).href));
    expect(await largeursImages(await officeToPdf(p, nom))).not.toContain(37);
  });

  it('garde les images contenues dans le document', async () => {
    const p = await docx({ octets: png });
    expect(await largeursImages(await officeToPdf(p, 'a.docx'))).toContain(37);
  });
});
