import { describe, it, expect } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { diffTexts } from '../../src/services/docs/text.service.js';
import { csvToExcel } from '../../src/services/docs/sheet.service.js';
import { outputPath } from '../../src/utils/tmp.js';

/**
 * Deux outils qui ont été RÉELLEMENT cassés — pas lents,
 * pas imparfaits : ils annonçaient un résultat faux, en code 200.
 *
 * « Comparer deux textes » déclarait identiques deux textes qui ne l'étaient pas, parce qu'il
 * comparait position par position tout en filtrant sur une appartenance GLOBALE : une ligne
 * simplement déplacée existait dans les deux ensembles et disparaissait des deux côtés.
 *
 * « CSV en Excel » supposait la virgule. Or Excel exporte en POINT-VIRGULE dans toutes les
 * locales où la virgule est le séparateur décimal — français, allemand, espagnol, italien,
 * portugais — c'est-à-dire pour la majorité des visiteurs de ce site.
 */

const ecrire = async (nom: string, contenu: string): Promise<string> => {
  const p = outputPath(nom);
  await writeFile(p, contenu, 'utf8');
  return p;
};

describe('comparer deux textes', () => {
  it('voit deux lignes INTERVERTIES, que l’ancienne version manquait', async () => {
    // Le cas exact du défaut : « deux » et « trois » échangent leur place. L'ancienne
    // version ne signalait rien, les deux lignes étant présentes dans les deux textes.
    const a = await ecrire('diff-a.txt', 'ligne un\nligne deux\nligne trois\nligne quatre\n');
    const b = await ecrire('diff-b.txt', 'ligne un\nligne trois\nligne deux\nligne quatre\n');
    const rapport = await readFile(await diffTexts(a, b), 'utf8');

    expect(rapport, 'deux textes différents ne sont pas identiques').not.toContain('identiques');
    // Un déplacement se lit comme un retrait ET un ajout : c'est ce qu'on attend d'une
    // comparaison de séquences.
    expect(rapport).toMatch(/[-+].*ligne (deux|trois)/);
  });

  it('signale un retrait, que l’ancienne version manquait aussi', async () => {
    const a = await ecrire('diff-c.txt', 'alpha\nbeta\ngamma\n');
    const b = await ecrire('diff-d.txt', 'alpha\ngamma\n');
    const rapport = await readFile(await diffTexts(a, b), 'utf8');

    expect(rapport).not.toContain('identiques');
    expect(rapport).toMatch(/- \d+: beta/);
  });

  it('dit « identiques » quand ils le sont VRAIMENT', async () => {
    // Le garde-fou inverse : un correctif trop zélé qui signalerait des différences
    // partout serait tout aussi inutilisable.
    const a = await ecrire('diff-e.txt', 'une ligne\nune autre\n');
    const b = await ecrire('diff-f.txt', 'une ligne\nune autre\n');
    expect(await readFile(await diffTexts(a, b), 'utf8')).toContain('identiques');
  });

  it('refuse clairement au-delà du plafond, au lieu d’épuiser la mémoire', async () => {
    // La comparaison fine coûte le PRODUIT des deux longueurs : sans plafond, deux fichiers
    // de 20 000 lignes demanderaient des gigaoctets.
    const grand = `${Array.from({ length: 5000 }, (_, i) => `ligne ${i}`).join('\n')}\n`;
    const a = await ecrire('diff-g.txt', grand);
    const b = await ecrire('diff-h.txt', `${grand}derniere\n`);
    const rapport = await readFile(await diffTexts(a, b), 'utf8');
    expect(rapport).toMatch(/maximum|impossible/i);
  });
});

describe('CSV en Excel', () => {
  it('détecte le point-virgule, le séparateur d’Excel en français', async () => {
    // Avant correction : la ligne entière tombait dans UNE cellule, et « 1,50 » était
    // coupé en deux au passage.
    const csv = await ecrire('sep.csv', 'nom;quantite;prix\nStylo;12;1,50\nCahier;3;4,20\n');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await csvToExcel(csv));
    const ws = wb.worksheets[0]!;

    expect(ws.getRow(1).cellCount, 'trois colonnes attendues, pas une').toBe(3);
    expect(String(ws.getRow(1).getCell(1).value)).toBe('nom');
    expect(String(ws.getRow(1).getCell(3).value)).toBe('prix');
    expect(String(ws.getRow(2).getCell(1).value)).toBe('Stylo');
    // La décimale française reste entière : c'est elle qui était coupée en deux cellules.
    expect(String(ws.getRow(2).getCell(3).value)).toContain('1');
  });

  it('détecte toujours la virgule, sans quoi le correctif casserait l’usage courant', async () => {
    const csv = await ecrire('virg.csv', 'nom,quantite,prix\nStylo,12,1.50\nCahier,3,4.20\n');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await csvToExcel(csv));
    const ws = wb.worksheets[0]!;

    expect(ws.getRow(1).cellCount).toBe(3);
    expect(String(ws.getRow(1).getCell(2).value)).toBe('quantite');
    expect(String(ws.getRow(2).getCell(1).value)).toBe('Stylo');
  });

  it('détecte la tabulation', async () => {
    const csv = await ecrire('tab.csv', 'nom\tquantite\nStylo\t12\n');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await csvToExcel(csv));
    expect(wb.worksheets[0]!.getRow(1).cellCount).toBe(2);
  });
});

describe('visualiseur EXIF', () => {
  it('montre ce qui IDENTIFIE : auteur, droits, description, numéro de série', async () => {
    // La raison d'être de cet outil est de montrer au visiteur ce que sa photo révèle de LUI.
    // La liste blanche d'origine ne gardait que des champs techniques : sur une image portant
    // Artist, Copyright et ImageDescription, l'écran n'affichait que « Canon EOS 5D » et
    // « sharp ». Le nom de l'auteur restait caché — exactement ce qu'il faut voir avant de
    // publier une image.
    const sharp = (await import('sharp')).default;
    const buf = await sharp({ create: { width: 60, height: 40, channels: 3, background: { r: 200, g: 100, b: 50 } } })
      .withExif({ IFD0: {
        Make: 'Canon', Model: 'EOS 5D', Artist: 'Camille',
        Copyright: '(c) 2026 pourlepeuple', ImageDescription: 'Photo d essai',
        Software: 'sharp',
      } })
      .jpeg().toBuffer();
    const p = outputPath('exif-essai.jpg');
    await writeFile(p, buf);

    const { readExifData } = await import('../../src/services/privacy/privacy.service.js');
    const r = await readExifData(p);
    const etiquettes = r.fields.map((f) => f.label);

    expect(r.hasExif).toBe(true);
    expect(etiquettes, 'le nom de l’auteur est la donnée personnelle la plus évidente').toContain('Auteur');
    expect(etiquettes).toContain('Droits');
    expect(etiquettes).toContain('Description');
    expect(r.fields.find((f) => f.label === 'Auteur')?.value).toBe('Camille');
    // Non-régression : les champs techniques d'origine restent affichés.
    expect(etiquettes).toContain('Appareil');
  });

  it('dit honnêtement qu’il n’y a rien quand l’image est propre', async () => {
    const sharp = (await import('sharp')).default;
    const p = outputPath('exif-propre.png');
    await writeFile(p, await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer());
    const { readExifData } = await import('../../src/services/privacy/privacy.service.js');
    expect((await readExifData(p)).hasExif).toBe(false);
  });
});

describe('Excel en JSON', () => {
  it('explique au lieu de rendre 500 sur un fichier qui n’est pas un classeur', async () => {
    // Un .xlsx est une
    // archive ; sur du texte renommé, la bibliothèque levait une erreur technique qui
    // remontait nue en « Erreur interne du serveur ».
    const { excelToJson } = await import('../../src/services/docs/sheet.service.js');
    const p = outputPath('faux.xlsx');
    await writeFile(p, 'ceci est du texte, pas un classeur\n', 'utf8');

    await expect(excelToJson(p)).rejects.toMatchObject({ statusCode: 422 });
    await expect(excelToJson(p)).rejects.toThrow(/classeur Excel/i);
  });

  it('lit toujours un vrai classeur', async () => {
    // Le garde-fou inverse : un filtre trop large casserait l'outil pour tout le monde.
    const { excelToJson } = await import('../../src/services/docs/sheet.service.js');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Feuille');
    ws.addRow(['nom', 'quantite']);
    ws.addRow(['Stylo', 12]);
    const p = outputPath('vrai.xlsx');
    await wb.xlsx.writeFile(p);

    const donnees = JSON.parse(await readFile(await excelToJson(p), 'utf8'));
    expect(donnees).toHaveLength(1);
    expect(donnees[0].nom).toBe('Stylo');
  });
});

describe('compter les mots', () => {
  it('ne compte pas une ligne de trop quand le fichier finit par un saut de ligne', async () => {
    // Presque tous les fichiers texte finissent par un saut de ligne : il TERMINE la dernière
    // ligne, il n'en ouvre pas une nouvelle. Le découpage brut annonçait donc systématiquement
    // une ligne de trop — deux pour un fichier qui n'en a qu'une.
    const { countTextData } = await import('../../src/services/docs/text.service.js');

    expect((await countTextData(await ecrire('c1.txt', 'une seule ligne\n'))).lines).toBe(1);
    expect((await countTextData(await ecrire('c2.txt', 'a\nb\nc\n'))).lines).toBe(3);
    // Sans saut final, le compte ne change pas : c'est le même contenu.
    expect((await countTextData(await ecrire('c3.txt', 'a\nb\nc'))).lines).toBe(3);
    // Une ligne vide au milieu compte, elle : elle fait partie du document.
    expect((await countTextData(await ecrire('c4.txt', 'a\n\nb\n'))).lines).toBe(3);
    expect((await countTextData(await ecrire('c5.txt', ''))).lines).toBe(0);
  });
});
