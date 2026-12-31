import { describe, it, expect } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PDFDocument, PDFName, PDFRef, PDFDict, PDFArray, PDFString, StandardFonts } from 'pdf-lib';
import { outputPath } from '../../src/utils/tmp.js';
import { hexToRgb } from '../../src/services/image/process.js';
import { replaceColorImage } from '../../src/services/image/channel.service.js';
import { thresholdImage } from '../../src/services/image/filters.service.js';
import { borderImage } from '../../src/services/image/geometry.service.js';
import { paletteColors } from '../../src/services/image/analyze.service.js';
import { socialCropsZip } from '../../src/services/image/derive.service.js';
import { flattenPdf } from '../../src/services/pdf/flatten.service.js';
import { stripPdfMetadata } from '../../src/services/pdf/metadata.service.js';
import { detectFileTypeData } from '../../src/services/privacy/privacy.service.js';
import { generateQr } from '../../src/services/qr/qr.service.js';
import { lireZip, ecrireZip, retoucherEntreeZip } from '../../src/utils/zip.js';

/**
 * Huit défauts déjà corrigés, à ne pas voir revenir.
 *
 * Point commun : aucun ne provoque d'erreur. Tous rendent un fichier, en code 200, et tous
 * mentent sur ce fichier — une couleur remplacée qui n'est pas la bonne, une image « à deux
 * niveaux » qui en a 146, un outil de confidentialité qui laisse l'auteur en clair. C'est
 * exactement la catégorie de défaut qu'un banc d'essai regardant les codes HTTP ne voit pas.
 *
 * Les tests se répartissent en deux familles, et le commentaire de chacun dit laquelle : ceux
 * qui échouent sur le code d'avant — la preuve du correctif — et les GARDE-FOUS, qui passaient
 * déjà et dont le rôle est d'attraper un correctif trop zélé. Prétendre que tous relèvent de
 * la première famille serait faux, et rendrait le fichier moins lisible, pas plus rassurant.
 */

const ecrire = async (nom: string, donnees: Buffer): Promise<string> => {
  const p = outputPath(nom);
  await writeFile(p, donnees);
  return p;
};

/** Image faite de bandes verticales de couleurs imposées. */
async function bandes(couleurs: Array<[number, number, number]>, l = 120, h = 40): Promise<Buffer> {
  const px = Buffer.alloc(l * h * 3);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < l; x += 1) {
      const c = couleurs[Math.min(couleurs.length - 1, Math.floor((x / l) * couleurs.length))]!;
      const i = (y * l + x) * 3;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
    }
  }
  return sharp(px, { raw: { width: l, height: h, channels: 3 } }).png().toBuffer();
}

describe('code couleur illisible', () => {
  it('refuse au lieu de repeindre une AUTRE couleur en silence', async () => {
    // Le cas exact mesuré : image mi-blanche mi-rouge, on demande de
    // remplacer « rouge » (un mot, pas un code) par du vert. L'ancien code retombait sur
    // son défaut #ffffff et repeignait la moitié BLANCHE, en code 200.
    const src = await ecrire('lot8-moities.png', await bandes([[255, 255, 255], [255, 0, 0]], 40, 20));
    await expect(replaceColorImage(src, { from: 'rouge', to: '#00ff00', tolerance: 10 }))
      .rejects.toThrow(/couleur illisible/i);
  });

  it('remplace bien la couleur quand le code est valide', async () => {
    // Le garde-fou inverse : un contrôle trop zélé casserait l'outil pour tout le monde.
    const src = await ecrire('lot8-moities2.png', await bandes([[255, 255, 255], [255, 0, 0]], 40, 20));
    const { path } = await replaceColorImage(src, { from: '#ff0000', to: '#00ff00', tolerance: 10 });
    const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number): string => {
      const i = (10 * info.width + x) * 3;
      return `${data[i]},${data[i + 1]},${data[i + 2]}`;
    };
    expect(pixel(35), 'le rouge devient vert').toBe('0,255,0');
    expect(pixel(5), 'le blanc reste blanc').toBe('255,255,255');
  });

  it('GARDE-FOU : « transparent » reste accepté sur le cadre, l’interface le propose', async () => {
    // C'est la SEULE valeur non hexadécimale légitime de toute la plateforme, et l'étiquette
    // du champ l'annonce au visiteur : « Couleur (ou "transparent") ». Elle n'est protégée
    // que par une comparaison de chaîne, sans quoi elle rendrait désormais une 400 sur un
    // usage documenté dans l'interface.
    const src = await ecrire('lot8-cadre.png', await bandes([[90, 140, 200]], 30, 30));
    const { ext } = await borderImage(src, { width: 5, color: 'transparent' });
    expect(ext, 'un cadre transparent impose un format qui porte la transparence').toBe('png');
    await expect(borderImage(src, { width: 5, color: '#ff0000' })).resolves.toBeDefined();
    await expect(borderImage(src, { width: 5 })).resolves.toBeDefined();
    // `borderImage` n'est pas `async` : elle lève AVANT de rendre sa promesse. L'enveloppe
    // rend le test vrai dans les deux cas, aujourd'hui comme si la fonction devenait async.
    await expect((async () => borderImage(src, { width: 5, color: 'bleu' }))())
      .rejects.toThrow(/couleur illisible/i);
  });

  it('accepte les formes courtes et le champ vide', () => {
    expect(hexToRgb('#f00')).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb('00ff00')).toEqual({ r: 0, g: 255, b: 0 });
    expect(hexToRgb(undefined, { r: 1, g: 2, b: 3 })).toEqual({ r: 1, g: 2, b: 3 });
    expect(hexToRgb('   ', { r: 1, g: 2, b: 3 })).toEqual({ r: 1, g: 2, b: 3 });
    expect(() => hexToRgb('rgb(255,0,0)')).toThrow(/couleur illisible/i);
  });
});

describe('couleurs du QR code', () => {
  it('refuse un code illisible au lieu de rendre un QR d’une autre couleur', async () => {
    // Le générateur de QR avait sa PROPRE version du repli silencieux. Le visiteur choisit
    // ses couleurs pour un support précis — une affiche, un menu — et recevait du noir
    // sur blanc sans savoir pourquoi.
    await expect(generateQr('https://pourlepeuple.fr', { fg: 'bleu' })).rejects.toThrow(/couleur illisible/i);
  });

  it('accepte les codes valides et le champ vide', async () => {
    await expect(generateQr('https://pourlepeuple.fr', { fg: '#123456', bg: '#fff' })).resolves.toMatch(/\.png$/);
    await expect(generateQr('https://pourlepeuple.fr', {})).resolves.toMatch(/\.png$/);
  });
});

describe('seuil noir et blanc', () => {
  it('rend un PNG à DEUX niveaux, pas un JPEG à cent quarante-six', async () => {
    // Mesuré avec une photo : 146 valeurs distinctes en sortie. Le JPEG
    // compresse par blocs de fréquences ; un contour franc entre 0 et 255 y produit un halo.
    const photo = await sharp({ create: { width: 120, height: 120, channels: 3, background: { r: 20, g: 20, b: 20 } } })
      .composite([{
        input: await sharp({ create: { width: 60, height: 120, channels: 3, background: { r: 235, g: 235, b: 235 } } }).png().toBuffer(),
        left: 60, top: 0,
      }])
      .jpeg({ quality: 95 }).toBuffer();
    const src = await ecrire('lot8-contour.jpg', photo);

    const { path, ext } = await thresholdImage(src, 128);
    expect(ext, 'un format sans perte, sinon le seuillage est annulé au ré-encodage').toBe('png');

    const meta = await sharp(path).metadata();
    expect(meta.format).toBe('png');
    const { data } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const niveaux = new Set<number>();
    for (let i = 0; i < data.length; i += 1) niveaux.add(data[i]!);
    expect([...niveaux].sort((a, b) => a - b), 'deux niveaux, et seulement deux').toEqual([0, 255]);
  });
});

describe('palette de couleurs dominantes', () => {
  it('ne rend jamais deux couleurs indiscernables', async () => {
    // Un dégradé serré : les seaux voisins portent des teintes quasi identiques. L'ancien
    // algorithme prenait les six seaux les plus peuplés — donc six voisins immédiats.
    const l = 150; const h = 40;
    const px = Buffer.alloc(l * h * 3);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < l; x += 1) {
        const i = (y * l + x) * 3;
        const v = 20 + Math.round((x / (l - 1)) * 40);
        px[i] = v; px[i + 1] = Math.round(v * 0.6); px[i + 2] = 180;
      }
    }
    const src = await ecrire('lot8-degrade.png', await sharp(px, { raw: { width: l, height: h, channels: 3 } }).png().toBuffer());

    const { colors } = await paletteColors(src);
    expect(colors.length).toBeGreaterThan(0);
    for (let a = 0; a < colors.length; a += 1) {
      for (let b = a + 1; b < colors.length; b += 1) {
        const d = Math.abs(colors[a]!.r - colors[b]!.r)
          + Math.abs(colors[a]!.g - colors[b]!.g)
          + Math.abs(colors[a]!.b - colors[b]!.b);
        expect(d, `${colors[a]!.hex} et ${colors[b]!.hex} sont la même couleur à l’œil`).toBeGreaterThanOrEqual(48);
      }
    }
  });

  it('rend toujours six couleurs sur une image qui en contient six', async () => {
    // Non-régression : le tri par écart ne doit pas appauvrir une image réellement variée.
    const src = await ecrire('lot8-six.png', await bandes([
      [220, 30, 30], [30, 200, 40], [40, 60, 230], [240, 220, 20], [15, 15, 15], [250, 250, 250],
    ], 180, 40));
    const { colors } = await paletteColors(src);
    expect(colors).toHaveLength(6);
  });
});

describe('recadrages réseaux sociaux', () => {
  it('prévient quand il a dû agrandir la source', async () => {
    const src = await ecrire('lot8-petite.png', await sharp({
      create: { width: 300, height: 200, channels: 3, background: { r: 30, g: 90, b: 160 } },
    }).png().toBuffer());

    const entrees = lireZip(await readFile(await socialCropsZip(src)));
    const avis = entrees.find((e) => e.nom === 'LISEZMOI.txt');
    expect(avis, 'six fichiers agrandis sans un mot, c’est un mensonge sur la qualité').toBeDefined();
    const texte = avis!.donnees.toString('utf8');
    expect(texte).toContain('300');
    expect(texte).toContain('story-1080x1920');
    // Les six recadrages restent livrés : au visiteur de juger si le flou lui convient.
    expect(entrees.filter((e) => e.nom.endsWith('.jpg'))).toHaveLength(6);
  });

  it('GARDE-FOU : ne dit rien quand la source est assez grande', async () => {
    const src = await ecrire('lot8-grande.png', await sharp({
      create: { width: 2000, height: 2000, channels: 3, background: { r: 200, g: 40, b: 90 } },
    }).png().toBuffer());
    const entrees = lireZip(await readFile(await socialCropsZip(src)));
    expect(entrees.map((e) => e.nom)).not.toContain('LISEZMOI.txt');
  });

  it('lit les dimensions APRÈS redressement EXIF, comme les recadrages', async () => {
    // Une photo de téléphone en mode portrait est stockée en paysage avec un marqueur
    // d'orientation. `metadata()` rend les dimensions du FICHIER ; les recadrages, eux,
    // travaillent sur l'image redressée. Prendre les mauvaises trompe dans les deux sens.
    //
    // Ici : 1900 × 1000 dans le fichier, donc 1000 × 1900 à l'écran. « twitter-1600x900 »
    // demande 1600 de large : c'est un agrandissement réel, que les dimensions du fichier
    // (1900 de large) faisaient passer inaperçu.
    const portrait = await sharp({ create: { width: 1900, height: 1000, channels: 3, background: { r: 60, g: 110, b: 70 } } })
      .jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const src = await ecrire('lot8-portrait.jpg', portrait);

    const avis = lireZip(await readFile(await socialCropsZip(src))).find((e) => e.nom === 'LISEZMOI.txt');
    expect(avis, 'un agrandissement réel doit être signalé, orientation ou non').toBeDefined();
    const texte = avis!.donnees.toString('utf8');
    expect(texte, 'les dimensions annoncées sont celles que le visiteur voit').toContain('1000 × 1900');
    expect(texte).toContain('twitter-1600x900');
  });
});

describe('aplatir un PDF', () => {
  it('ne laisse aucune référence pointant dans le vide', async () => {
    // `flatten()` supprime les objets d'annotation mais laisse la page les référencer.
    // Mesuré : trois champs, trois références mortes.
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const police = await doc.embedFont(StandardFonts.Helvetica);
    const form = doc.getForm();
    for (const [nom, y] of [['nom', 150], ['ville', 110], ['note', 70]] as Array<[string, number]>) {
      const champ = form.createTextField(nom);
      champ.setText(`valeur ${nom}`);
      champ.addToPage(page, { x: 20, y, width: 200, height: 24, font: police });
    }
    const src = await ecrire('lot8-formulaire.pdf', Buffer.from(await doc.save()));

    const sortie = await PDFDocument.load(await readFile(await flattenPdf(src)), { ignoreEncryption: true });
    const annots = sortie.getPages()[0]!.node.Annots();
    let mortes = 0;
    for (let i = 0; i < (annots?.size() ?? 0); i += 1) {
      const e = annots!.get(i);
      if (e instanceof PDFRef && sortie.context.lookup(e) === undefined) mortes += 1;
    }
    expect(mortes, 'un PDF mal formé peut être rejeté par un validateur ou une signature').toBe(0);
    expect(sortie.getPageCount(), 'la page survit à l’élagage').toBe(1);
  });

  it('GARDE-FOU : les liens hypertextes d’un PDF sans formulaire survivent', async () => {
    // Le compteur de références mortes vaut zéro aussi bien si l'élagage est juste que s'il
    // supprimait TOUT `/Annots` : il ne peut donc pas, seul, prouver l'innocuité. C'est ce
    // test-ci qui la prouve.
    const doc = await PDFDocument.create();
    const police = await doc.embedFont(StandardFonts.Helvetica);
    for (const url of ['https://pourlepeuple.fr', 'https://example.org']) {
      const page = doc.addPage([300, 200]);
      page.drawText('Lien', { x: 30, y: 150, size: 14, font: police });
      const lien = doc.context.obj({
        Type: 'Annot', Subtype: 'Link', Rect: [30, 145, 130, 165], Border: [0, 0, 0],
        A: { Type: 'Action', S: 'URI', URI: url },
      });
      const tableau = PDFArray.withContext(doc.context);
      tableau.push(doc.context.register(lien));
      page.node.set(PDFName.of('Annots'), tableau);
    }
    const src = await ecrire('lot8-liens.pdf', Buffer.from(await doc.save()));

    const sortie = await PDFDocument.load(await readFile(await flattenPdf(src)), { ignoreEncryption: true });
    const urls: string[] = [];
    for (const page of sortie.getPages()) {
      const annots = page.node.Annots();
      for (let i = 0; i < (annots?.size() ?? 0); i += 1) {
        const dict = sortie.context.lookup(annots!.get(i), PDFDict);
        const action = sortie.context.lookup(dict.get(PDFName.of('A')), PDFDict);
        urls.push((action.get(PDFName.of('URI')) as PDFString).decodeText());
      }
    }
    expect(urls).toEqual(['https://pourlepeuple.fr', 'https://example.org']);
  });

  it('n’invente pas de formulaire sur un PDF qui n’en a pas', async () => {
    // `getForm()` appelle `getOrCreateAcroForm()`, qui CRÉE et enregistre un `/AcroForm` vide
    // quand il n'y en a pas : le document rendu portait une structure de formulaire qu'il
    // n'avait jamais eue.
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    const src = await ecrire('lot8-sans-form.pdf', Buffer.from(await doc.save()));
    const sortie = await PDFDocument.load(await readFile(await flattenPdf(src)), { ignoreEncryption: true });
    expect(sortie.catalog.get(PDFName.of('AcroForm'))).toBeUndefined();
  });

  it('ne rend pas 500 sur un PDF dont /Annots n’est pas un tableau', async () => {
    // Certains générateurs écrivent n'importe quoi. Avant l'élagage, `flattenPdf` ne
    // consultait jamais `/Annots` sur un document sans formulaire : un tel fichier passait.
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    page.node.set(PDFName.of('Annots'), doc.context.obj({ Type: 'Annot' }));
    const src = await ecrire('lot8-annots-tordu.pdf', Buffer.from(await doc.save()));
    await expect(flattenPdf(src)).resolves.toMatch(/\.pdf$/);
  });
});

describe('supprimer les métadonnées d’un PDF', () => {
  it('efface la date de création ET le bloc XMP, jusque dans les octets', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    doc.setTitle('Titre prive');
    doc.setAuthor('Jean Dupont');
    doc.setCreator('Microsoft Word');
    doc.setCreationDate(new Date('2019-03-14T09:26:53Z'));
    // Le bloc XMP qu'écrivent Acrobat, InDesign et Word EN PLUS du dictionnaire
    // d'information : vider ce dernier laissait le nom de l'auteur lisible en clair.
    const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><dc:creator>Jean Dupont</dc:creator>'
      + '<xmp:CreateDate>2019-03-14T09:26:53Z</xmp:CreateDate></x:xmpmeta>';
    const flux = doc.context.stream(xmp, { Type: PDFName.of('Metadata'), Subtype: PDFName.of('XML') });
    doc.catalog.set(PDFName.of('Metadata'), doc.context.register(flux));
    const src = await ecrire('lot8-meta.pdf', Buffer.from(await doc.save()));

    const octets = await readFile(await stripPdfMetadata(src));
    const sortie = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });

    expect(sortie.getCreationDate(), 'la date dit quand vous avez rédigé').toBeUndefined();
    expect(sortie.getModificationDate()).toBeUndefined();
    expect(sortie.getAuthor()).toBeUndefined();
    const info = sortie.context.lookupMaybe(sortie.context.trailerInfo.Info, PDFDict);
    expect(info ? info.keys().length : 0, 'aucune clé résiduelle dans /Info').toBe(0);
    expect(sortie.catalog.get(PDFName.of('Metadata'))).toBeUndefined();

    // Le test qui compte : la chaîne ne doit plus exister DANS LE FICHIER. Retirer la clé
    // sans supprimer l'objet laissait le flux XMP écrit, orphelin mais lisible.
    const brut = octets.toString('latin1');
    expect(brut, 'le nom doit disparaître des octets, pas seulement de l’API').not.toContain('Jean Dupont');
    // On cherche la DATE, pas le nombre : « 2019 » tout seul peut apparaître comme longueur
    // de flux ou numéro d'objet, et rendrait ce test intermittent sans qu'aucune métadonnée
    // n'ait fui. Les deux écritures d'une date en PDF sont « D:2019… » et « 2019-… » (XMP).
    expect(brut, 'aucune date de création, ni au format PDF ni au format XMP').not.toMatch(/D:2019|2019-03-14/);
    expect(sortie.getPageCount(), 'le contenu des pages n’est pas touché').toBe(1);
  });

  it('efface AUSSI les clés que la liste blanche ne connaissait pas, et l’identifiant', async () => {
    // Word écrit `/Company` et `/SourceModified`, les logiciels métier écrivent ce qu'ils
    // veulent : une liste blanche de neuf clés ne peut pas suivre. Et `/ID` relie entre elles
    // toutes les versions d'un même fichier — le reproche exact fait au bloc XMP.
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    const info = doc.context.obj({
      Title: 'Rapport interne', Company: 'ACME SARL', SourceModified: 'D:20190314092653',
    });
    doc.context.trailerInfo.Info = doc.context.register(info);
    const src = await ecrire('lot8-meta2.pdf', Buffer.from(await doc.save()));

    const octets = await readFile(await stripPdfMetadata(src));
    const sortie = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
    const restant = sortie.context.lookupMaybe(sortie.context.trailerInfo.Info, PDFDict);
    expect(restant ? restant.keys().length : 0).toBe(0);
    expect(sortie.context.trailerInfo.ID, 'l’identifiant de document est un identifiant').toBeUndefined();
    const brut = octets.toString('latin1');
    expect(brut).not.toContain('ACME SARL');
    expect(brut).not.toContain('Rapport interne');
  });
});

describe('détecteur de type de fichier', () => {
  it('ne crie pas au loup sur « .jpeg », qui est le même format que « .jpg »', async () => {
    const jpg = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 9, g: 9, b: 9 } } }).jpeg().toBuffer();
    const src = await ecrire('lot8-photo.jpg', jpg);
    // Une fausse alerte sur un outil de confidentialité apprend au visiteur à ignorer
    // l'avertissement — y compris le jour où il est fondé.
    expect((await detectFileTypeData(src, 'photo.jpeg')).mismatch).toBe(false);
    expect((await detectFileTypeData(src, 'photo.jpg')).mismatch).toBe(false);
  });

  it('GARDE-FOU : signale toujours un vrai déguisement', async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer();
    const src = await ecrire('lot8-faux.png', png);
    const r = await detectFileTypeData(src, 'facture.pdf');
    expect(r.mismatch).toBe(true);
    expect(r.detectedExt).toBe('png');
  });

  it('n’alerte pas sur un document bureautique, qui EST une archive ZIP', async () => {
    // La relation doit valoir dans les deux sens : un `.docx` reconnu « zip » n'est pas un
    // déguisement, et un `.docx` renommé `.zip` non plus — c'est la manipulation courante
    // pour aller regarder l'intérieur d'un document.
    const p = outputPath('lot8-doc.zip');
    await ecrireZip([{ nom: 'contenu.xml', donnees: Buffer.from('<x/>', 'utf8') }], p);
    expect((await detectFileTypeData(p, 'rapport.docx')).mismatch).toBe(false);
    expect((await detectFileTypeData(p, 'archive.zip')).mismatch).toBe(false);
  });
});

describe('lecture d’archives ZIP', () => {
  it('relit ce qu’elle a écrit, y compris en UTF-8', async () => {
    const entrees = [
      { nom: 'a/premier.txt', donnees: Buffer.from('déjà vu — accents et tirets cadratins', 'utf8') },
      { nom: 'binaire.dat', donnees: Buffer.from([0, 1, 2, 250, 251, 252, 0]) },
      { nom: 'vide.txt', donnees: Buffer.alloc(0) },
    ];
    const p = outputPath('lot8-essai.zip');
    await ecrireZip(entrees, p);
    const relues = lireZip(await readFile(p));
    expect(relues.map((e) => e.nom)).toEqual(entrees.map((e) => e.nom));
    for (let i = 0; i < entrees.length; i += 1) {
      expect(relues[i]!.donnees.equals(entrees[i]!.donnees), entrees[i]!.nom).toBe(true);
    }
  });

  it('retouche une entrée et laisse les autres intactes', async () => {
    const p = outputPath('lot8-retouche.zip');
    await ecrireZip([
      { nom: 'word/document.xml', donnees: Buffer.from('<w:body><w:sectPr /></w:body>', 'utf8') },
      { nom: 'garde.bin', donnees: Buffer.from([7, 7, 7]) },
    ], p);

    const fait = await retoucherEntreeZip(p, 'word/document.xml', (x) => x.replace('<w:sectPr />', '<w:sectPr><w:pgSz /></w:sectPr>'));
    expect(fait).toBe(true);
    const apres = lireZip(await readFile(p));
    expect(apres.find((e) => e.nom === 'word/document.xml')!.donnees.toString('utf8')).toContain('pgSz');
    expect(apres.find((e) => e.nom === 'garde.bin')!.donnees.equals(Buffer.from([7, 7, 7]))).toBe(true);
  });

  it('laisse le fichier intact plutôt que de le corrompre quand il ne comprend pas', async () => {
    // Une retouche cosmétique ne doit jamais pouvoir détruire le document qu'elle améliore.
    const p = outputPath('lot8-pas-un-zip.bin');
    await writeFile(p, Buffer.from('ceci n’est pas une archive', 'utf8'));
    expect(await retoucherEntreeZip(p, 'word/document.xml', (x) => `${x}!`)).toBe(false);
    expect((await readFile(p)).toString('utf8')).toBe('ceci n’est pas une archive');

    const zip = outputPath('lot8-sans-cible.zip');
    await ecrireZip([{ nom: 'autre.txt', donnees: Buffer.from('x') }], zip);
    const avant = await readFile(zip);
    expect(await retoucherEntreeZip(zip, 'word/document.xml', (x) => `${x}!`)).toBe(false);
    expect((await readFile(zip)).equals(avant)).toBe(true);
  });

  it('laisse le fichier intact quand la transformation elle-même échoue', async () => {
    // Le cas qui perdait le document : l'écriture ouvrait le chemin qu'on venait de LIRE,
    // ce qui le tronque immédiatement. On écrit désormais à côté puis on renomme.
    const p = outputPath('lot8-transfo-ratee.zip');
    await ecrireZip([{ nom: 'word/document.xml', donnees: Buffer.from('<w:body />', 'utf8') }], p);
    const avant = await readFile(p);
    expect(await retoucherEntreeZip(p, 'word/document.xml', () => { throw new Error('boum'); })).toBe(false);
    expect((await readFile(p)).equals(avant), 'l’archive d’origine doit survivre').toBe(true);
  });

  it('refuse ce qu’il ne saurait pas réécrire fidèlement', async () => {
    // ODT et EPUB imposent une entrée `mimetype` en premier et NON compressée ; `archiver`
    // déflate tout. Les entrées « répertoire » redeviendraient des fichiers vides. Dans les
    // deux cas la sortie serait refusée par un lecteur : mieux vaut ne rien faire.
    const odt = outputPath('lot8-faux.odt');
    await ecrireZip([
      { nom: 'mimetype', donnees: Buffer.from('application/vnd.oasis.opendocument.text') },
      { nom: 'content.xml', donnees: Buffer.from('<x/>') },
    ], odt);
    expect(await retoucherEntreeZip(odt, 'content.xml', () => '<y/>')).toBe(false);

    const avecDossier = outputPath('lot8-dossier.zip');
    await ecrireZip([
      { nom: 'word/', donnees: Buffer.alloc(0) },
      { nom: 'word/document.xml', donnees: Buffer.from('<w:body />') },
    ], avecDossier);
    expect(await retoucherEntreeZip(avecDossier, 'word/document.xml', () => '<w:body/>')).toBe(false);
  });

  it('refuse une archive tronquée, ZIP64 ou chiffrée au lieu de rendre des octets faux', async () => {
    const p = outputPath('lot8-a-tronquer.zip');
    await ecrireZip([{ nom: 'a.txt', donnees: Buffer.from('bonjour tout le monde') }], p);
    const bon = await readFile(p);

    // Tronquée : l'annuaire annonce des entrées qui ne sont plus dans le fichier.
    expect(() => lireZip(bon.subarray(0, bon.length - 40))).toThrow(/illisible/i);

    // ZIP64 : le nombre d'entrées est saturé, le vrai annuaire vit ailleurs.
    const zip64 = Buffer.from(bon);
    const fin = zip64.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    zip64.writeUInt16LE(0xffff, fin + 10);
    expect(() => lireZip(zip64)).toThrow(/ZIP64/i);

    // Chiffrée et STOCKÉE : c'est le cas qui rendait silencieusement du texte chiffré.
    const chiffre = Buffer.from(bon);
    let p2 = chiffre.readUInt32LE(fin + 16);
    chiffre.writeUInt16LE(chiffre.readUInt16LE(p2 + 8) | 0x0001, p2 + 8);
    expect(() => lireZip(chiffre)).toThrow(/chiffr/i);
    void p2;
  });
});
