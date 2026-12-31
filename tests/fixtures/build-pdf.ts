/**
 * Fabrique les PDF d'essai utilises par les tests d'integration.
 *
 * On les GENERE plutot que de les versionner : un binaire dans le depot vieillit mal,
 * et surtout personne ne peut verifier ce qu'il contient sans l'ouvrir. Ici, ce que
 * chaque fichier contient est ecrit noir sur blanc juste au-dessus.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));

/** PDF de 3 pages, avec du texte extractible et des metadonnees. */
export async function pdfTroisPages(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const police = await pdf.embedFont(StandardFonts.Helvetica);
  for (let p = 1; p <= 3; p += 1) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`Page ${p} — document d'essai`, { x: 50, y: 780, size: 18, font: police });
    page.drawText('Ligne de texte pour verifier l extraction.', { x: 50, y: 740, size: 12, font: police });
  }
  pdf.setTitle('Document d essai');
  pdf.setAuthor('pourlepeuple.fr');
  return pdf.save();
}

/** PDF d'une seule page. */
export async function pdfUnePage(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const police = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([595, 842]).drawText('Page unique', { x: 50, y: 700, size: 20, font: police });
  return pdf.save();
}

/**
 * PDF « scanne » : une IMAGE occupe toute la page, il n'y a AUCUN texte extractible.
 * C'est le cas d'usage le plus courant de l'outil d'extraction de texte — et celui qui
 * rendait un fichier vide sans explication.
 */
export async function pdfScanne(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  // Un PNG minimal, gris uni : le contenu importe peu, l'absence de texte compte seule.
  const png = await pdf.embedPng(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ));
  page.drawImage(png, { x: 0, y: 0, width: 595, height: 842 });
  return pdf.save();
}

/** PDF portant un vrai formulaire AcroForm. */
export async function pdfFormulaire(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const form = pdf.getForm();
  for (const [i, cle] of ['nom', 'ville', 'montant'].entries()) {
    const champ = form.createTextField(cle);
    champ.setText('');
    champ.addToPage(page, { x: 160, y: 700 - i * 50, width: 300, height: 22 });
  }
  return pdf.save();
}

/**
 * PDF CHIFFRE. pdf-lib ne sait pas chiffrer : on ecrit donc a la main un fichier
 * portant un dictionnaire /Encrypt valide. `isEncrypted` de pdf-lib se fonde sur la
 * PRESENCE de ce dictionnaire dans la table des references, ce qui suffit ici — le but
 * est de verifier que le site REFUSE proprement, pas de dechiffrer quoi que ce soit.
 */
export function pdfChiffre(): Buffer {
  const corps = [
    '%PDF-1.7',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj',
    '4 0 obj<</Filter/Standard/V 1/R 2/O<0000000000000000000000000000000000000000000000000000000000000000>'
      + '/U<0000000000000000000000000000000000000000000000000000000000000000>/P -1>>endobj',
  ].join('\n');
  const positions: number[] = [];
  let decalage = 0;
  for (const ligne of corps.split('\n')) {
    positions.push(decalage);
    decalage += ligne.length + 1;
  }
  const xref = `xref\n0 5\n0000000000 65535 f \n`
    + positions.slice(1).map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  const fin = `${xref}trailer<</Size 5/Root 1 0 R/Encrypt 4 0 R`
    + `/ID[<11111111111111111111111111111111><11111111111111111111111111111111>]>>\n`
    + `startxref\n${decalage}\n%%EOF`;
  return Buffer.from(`${corps}\n${fin}`, 'latin1');
}

/** Ecrit tous les fichiers dans tests/fixtures/ s'ils manquent. */
export async function assurerFixtures(): Promise<Record<string, string>> {
  await mkdir(ICI, { recursive: true });
  const fichiers: Record<string, () => Promise<Uint8Array> | Buffer> = {
    'trois-pages.pdf': pdfTroisPages,
    'une-page.pdf': pdfUnePage,
    'scanne.pdf': pdfScanne,
    'formulaire.pdf': pdfFormulaire,
    'chiffre.pdf': pdfChiffre,
  };
  const chemins: Record<string, string> = {};
  for (const [nom, faire] of Object.entries(fichiers)) {
    const chemin = path.join(ICI, nom);
    if (!existsSync(chemin)) await writeFile(chemin, await faire());
    chemins[nom] = chemin;
  }
  return chemins;
}
