import { mkdtemp, readdir, rm, readFile, stat, copyFile, open } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import path from 'node:path';
import { config } from '../../config/env.js';
import { run } from '../../utils/exec.js';
import { argumentProfil } from './libreoffice-profil.js';
import { isolerBureautique } from '../../utils/isolation.js';
import { outputPath } from '../../utils/tmp.js';
import { clampInt } from '../../utils/parse.js';
import { AppError } from '../../utils/errors.js';
import { ensureGhostscript } from './ghostscript.js';
import { verifierPdfRendu } from './apart.js';

/**
 * Plafond de diapositives.
 *
 * Chaque page devient une image en base64 dans le document intermédiaire : au-delà, le
 * fichier produit devient impraticable à ouvrir autant qu'à envoyer. Cent diapositives
 * couvrent très largement un support de présentation — au-delà, ce n'est plus une
 * présentation, c'est un document, et « PDF en images » répond mieux au besoin.
 */
const MAX_DIAPOSITIVES = 100;

/** Un pouce vaut 2,54 cm : c'est la seule conversion dont ce fichier a besoin. */
const CM_PAR_POUCE = 2.54;

const echapper = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Convertit un PDF en présentation PowerPoint, une page par diapositive.
 *
 * CE QUE CET OUTIL FAIT, ET CE QU'IL NE FAIT PAS. Un PDF n'a aucune structure de
 * diapositives : ni titres, ni zones de texte, ni plan. Reconstituer des diapositives
 * modifiables à partir de pages imprimées relèverait de la divination. On rend donc une
 * présentation dont chaque diapositive porte l'image FIDÈLE d'une page — ce qui sert le
 * besoin réel (projeter, annoter par-dessus, réordonner, insérer dans un autre support) sans
 * prétendre à un texte éditable qu'on ne peut pas honnêtement produire.
 *
 * COMMENT. Ghostscript rend chaque page en JPEG, puis on assemble un ODP PLAT — du XML pur,
 * sans archive — que LibreOffice convertit en PPTX. Ce détour vaut mieux que d'écrire du
 * OOXML à la main : un PPTX minimal demande une dizaine de fichiers exacts (thème, masque,
 * disposition, relations) sans moyen de valider autrement qu'à l'œil, là où LibreOffice est
 * un consommateur strict qui valide notre sortie en la produisant.
 *
 * LE PIÈGE : sans un élément `<office:styles/>` VIDE devant les styles
 * automatiques, LibreOffice ignore silencieusement la taille de page déclarée et impose son
 * défaut 16/9. Une page A4 en portrait ressortait alors écrasée dans une diapositive
 * panoramique. Quatre variantes essayées, une seule fonctionne : celle-ci.
 */
export async function pdfToPptx(inputPath: string, opts: { dpi?: number } = {}): Promise<string> {
  // Ghostscript sort en code 0 sur un PDF protégé : il ne peut pas servir de garde-fou.
  // On vérifie et on mesure les pages AVANT de lancer quoi que ce soit de coûteux.
  const ppp = clampInt(opts.dpi, 150, 72, 300);
  await verifierPdfRendu(inputPath, ppp, MAX_DIAPOSITIVES);
  const gs = await ensureGhostscript();

  const dir = await mkdtemp(path.join(config.dirs.output, 'pdf2pptx-'));
  try {
    try {
      await run(gs, [
        '-sDEVICE=jpeg', `-r${ppp}`, '-dJPEGQ=88',
        '-dNOPAUSE', '-dQUIET', '-dBATCH', '-dSAFER',
        `-sOutputFile=${path.join(dir, 'page-%03d.jpg')}`, inputPath,
      ], { timeoutMs: 180_000 });
    } catch {
      // Sans ce filet, un dépassement de délai remonte une erreur sans `statusCode` et le
      // visiteur reçoit « Erreur interne du serveur » pour un document simplement trop lourd.
      throw new AppError(
        'Le rendu des pages a échoué ou pris trop de temps. Essayez une finesse plus basse, '
        + 'ou divisez le document.',
        422,
      );
    }

    const pages = (await readdir(dir)).filter((f) => f.endsWith('.jpg')).sort();
    if (pages.length === 0) throw new AppError('Aucune page n’a pu être rendue en image.', 422);

    // TAILLE DE DIAPOSITIVE : le format le PLUS FRÉQUENT, et non celui de la première page.
    //
    // PowerPoint n'a qu'une taille pour tout le document — c'est le format qui l'impose, on
    // n'y peut rien. Reste à bien la choisir : prendre la première page donnerait des
    // diapositives portrait à un diaporama paysage qui commence par une couverture portrait.
    // La majorité est le choix qui déforme le moins de pages.
    //
    // Recensement SÉQUENTIEL, et non `Promise.all` : cent lectures simultanées gardaient cent
    // tampons vivants en même temps, ce qui contredisait frontalement le soin pris plus bas à
    // n'avoir qu'une image en mémoire à la fois. Chaque lecture est bornée à 64 Ko.
    const formats: Array<{ largeur: number; hauteur: number }> = [];
    for (const f of pages) formats.push(await dimensionsJpeg(path.join(dir, f)));
    const { largeur, hauteur } = formatDominant(formats);
    const L = (largeur / ppp) * CM_PAR_POUCE;
    const H = (hauteur / ppp) * CM_PAR_POUCE;

    const fodp = path.join(dir, 'diapositives.fodp');
    await ecrireFodp(fodp, dir, pages, L, H, ppp);

    const sortie = path.join(dir, 'out');
    // Profil isolé et réseau retiré, pour les mêmes raisons que « Office en PDF » : LibreOffice
    // suit les références externes des documents qu'on lui donne. Ici le document vient de
    // nous, mais la règle ne souffre pas d'exception — c'est ainsi qu'elle reste vraie.
    const cmd = await isolerBureautique({
      bin: config.libreoffice.bin,
      args: ['--headless', '--norestore',
        await argumentProfil(dir),
        '--convert-to', 'pptx', '--outdir', sortie, fodp],
    }, dir);
    try {
      await run(cmd.bin, cmd.args, { timeoutMs: 180_000 });
    } catch (err) {
      const e = err as { code?: string | number };
      if (e.code === 'ENOENT' || e.code === 127) {
        throw new AppError('Conversion indisponible (LibreOffice non installé sur le serveur).', 503);
      }
      throw new AppError('La conversion en présentation a échoué.', 422);
    }

    const produit = (await readdir(sortie).catch(() => [])).find((f) => f.toLowerCase().endsWith('.pptx'));
    if (!produit) throw new AppError('La conversion n’a produit aucune présentation.', 422);

    const { size } = await stat(path.join(sortie, produit));
    if (size === 0) throw new AppError('La présentation produite est vide.', 422);
    const dest = outputPath('presentation.pptx');
    await copyFile(path.join(sortie, produit), dest);
    return dest;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Dimensions en pixels d'un JPEG, lues dans ses marqueurs.
 *
 * On ne charge pas sharp pour cela : le fichier vient d'être écrit par Ghostscript, sa
 * structure est connue, et parcourir les marqueurs coûte quelques octets de lecture au lieu
 * d'un décodage complet de l'image.
 */
async function dimensionsJpeg(chemin: string): Promise<{ largeur: number; hauteur: number }> {
  // On ne lit QUE le début du fichier, et cette fois le code le fait vraiment.
  //
  // La première version annonçait « quelques octets de lecture » et appelait `readFile` sur
  // le fichier entier — plusieurs mégaoctets pour une page scannée, afin d'en extraire quatre.
  // Le marqueur de trame d'un JPEG se trouve dans ses premiers kilo-octets, baseline comme
  // progressif ; 64 Ko laissent une marge confortable, et l'on ne se rabat sur la lecture
  // complète que si le marqueur manque à l'appel.
  const fh = await open(chemin, 'r');
  try {
    const tampon = Buffer.alloc(65_536);
    const { bytesRead } = await fh.read(tampon, 0, tampon.length, 0);
    try {
      return dimensionsDepuisTampon(tampon.subarray(0, bytesRead));
    } catch {
      return dimensionsDepuisTampon(await readFile(chemin));
    }
  } finally {
    await fh.close();
  }
}

function dimensionsDepuisTampon(b: Buffer): { largeur: number; hauteur: number } {
  let i = 2; // saute SOI (0xFFD8)
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const marqueur = b[i + 1]!;
    // SOF0..SOF15, hors marqueurs qui ne décrivent pas une trame (DHT, JPG, DAC).
    if (marqueur >= 0xc0 && marqueur <= 0xcf && marqueur !== 0xc4 && marqueur !== 0xc8 && marqueur !== 0xcc) {
      return { hauteur: b.readUInt16BE(i + 5), largeur: b.readUInt16BE(i + 7) };
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new AppError('Image de page illisible.', 422);
}

/**
 * Écrit le document intermédiaire EN FLUX, une image à la fois.
 *
 * Assembler la chaîne entière en mémoire coûterait, pour cent pages à 150 ppp, une trentaine
 * de mégaoctets de JPEG, quarante en base64, et le double encore pour la chaîne JavaScript —
 * sur une petite machine. En flux, une seule image est en mémoire à la fois.
 */
/** Format de page le plus fréquent du document ; à égalité, celui de la première page. */
function formatDominant(
  formats: Array<{ largeur: number; hauteur: number }>,
): { largeur: number; hauteur: number } {
  const comptes = new Map<string, number>();
  for (const f of formats) {
    const cle = `${f.largeur}x${f.hauteur}`;
    comptes.set(cle, (comptes.get(cle) ?? 0) + 1);
  }
  let meilleur = formats[0]!;
  let meilleurCompte = comptes.get(`${meilleur.largeur}x${meilleur.hauteur}`) ?? 0;
  for (const f of formats) {
    const n = comptes.get(`${f.largeur}x${f.hauteur}`) ?? 0;
    if (n > meilleurCompte) { meilleur = f; meilleurCompte = n; }
  }
  return meilleur;
}

async function ecrireFodp(
  destination: string, dossier: string, pages: string[], L: number, H: number, ppp: number,
): Promise<void> {
  const flux = createWriteStream(destination, { encoding: 'utf8' });

  // ÉCOUTEUR D'ERREUR PERMANENT, et ce n'est pas une précaution de style.
  //
  // Une écriture de flux échoue de façon ASYNCHRONE : disque plein, quota, erreur d'E/S. Sans
  // écouteur, Node lève `ERR_UNHANDLED_ERROR`, `server.ts` attrape `uncaughtException` et
  // ARRÊTE LE PROCESSUS — tout le site tombe, requêtes en vol comprises. `once(flux, 'drain')`
  // n'en attache un que le temps de son attente : il restait des fenêtres découvertes, dont
  // la lecture de chaque image, qui est justement la plus longue.
  //
  // Et c'est ce service qui écrit le plus gros fichier temporaire de toute l'application.
  let echec: Error | null = null;
  flux.on('error', (e: Error) => { echec ??= e; });
  const verifier = (): void => {
    if (echec) throw new AppError('Écriture du document intermédiaire impossible (disque plein ?).', 507);
  };

  const ecrire = (s: string): void => { flux.write(s); };
  const cm = (v: number): string => `${v.toFixed(3)}cm`;

  ecrire(`<?xml version="1.0" encoding="UTF-8"?>
<office:document
 xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"
 office:version="1.3"
 office:mimetype="application/vnd.oasis.opendocument.presentation">
 <office:styles/>
 <office:automatic-styles>
  <style:page-layout style:name="PM1">
   <style:page-layout-properties fo:page-width="${cm(L)}" fo:page-height="${cm(H)}"
    fo:margin-top="0cm" fo:margin-bottom="0cm" fo:margin-left="0cm" fo:margin-right="0cm"/>
  </style:page-layout>
  <style:style style:name="dp1" style:family="drawing-page"/>
  <style:style style:name="gr1" style:family="graphic">
   <style:graphic-properties draw:stroke="none" draw:fill="none"/>
  </style:style>
 </office:automatic-styles>
 <office:master-styles>
  <style:master-page style:name="Default" style:page-layout-name="PM1" draw:style-name="dp1"/>
 </office:master-styles>
 <office:body><office:presentation>`);

  for (let i = 0; i < pages.length; i += 1) {
    const octets = await readFile(path.join(dossier, pages[i]!));

    // CHAQUE page garde SON rapport de forme, et c'est tout l'enjeu de cette boucle.
    //
    // Un document portrait contenant une page paysage — un tableau, un schéma — est un cas
    // très courant. La première version étirait cette page pour remplir la diapositive :
    // mesuré, une page 842 × 595 ressortait au rapport 0,707 au lieu de
    // 1,415, soit une image franchement déformée sur un outil qui promet la fidélité.
    //
    // PowerPoint n'ayant qu'une taille de diapositive pour tout le document, on ne peut pas
    // donner sa taille à chaque page. On INSCRIT donc chaque image dans la diapositive en
    // respectant ses proportions, centrée, avec des marges là où le format diffère. Pour les
    // pages au format dominant — la quasi-totalité — l'échelle vaut exactement 1 et l'image
    // remplit la diapositive comme avant.
    const { largeur, hauteur } = dimensionsDepuisTampon(octets);
    const li = (largeur / ppp) * CM_PAR_POUCE;
    const hi = (hauteur / ppp) * CM_PAR_POUCE;
    // Repli sur la diapositive pleine si une dimension est aberrante : sans lui, l'échelle
    // vaudrait `Infinity` ou `NaN`, et l'attribut XML porterait littéralement « NaNcm » —
    // un document invalide rendu sur un fichier parfaitement valide.
    const echelle = li > 0 && hi > 0 ? Math.min(L / li, H / hi) : 1;
    const lc = li > 0 && hi > 0 ? li * echelle : L;
    const hc = li > 0 && hi > 0 ? hi * echelle : H;

    ecrire(`
  <draw:page draw:name="${echapper(`Page ${i + 1}`)}" draw:master-page-name="Default" draw:style-name="dp1">
   <draw:frame draw:style-name="gr1" svg:x="${cm((L - lc) / 2)}" svg:y="${cm((H - hc) / 2)}" svg:width="${cm(lc)}" svg:height="${cm(hc)}">
    <draw:image><office:binary-data>${octets.toString('base64')}</office:binary-data></draw:image>
   </draw:frame>
  </draw:page>`);
    // Un seul point d'attente, entre deux images. La mémoire ne retient à cet instant qu'UNE
    // page — mais sous trois formes : le tampon binaire, sa transcription en base64 (environ
    // 1,33 fois), et la chaîne du gabarit qui la contient (autant). Compter « une image » est
    // donc optimiste d'un facteur trois ; c'est tout de même cent fois moins que d'assembler
    // le document entier en mémoire.
    if (flux.writableNeedDrain) await once(flux, 'drain');
    verifier();
  }

  ecrire('\n </office:presentation></office:body>\n</office:document>\n');
  flux.end();
  await once(flux, 'close');
  verifier();
}
