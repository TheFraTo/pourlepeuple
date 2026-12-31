import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
import bwipjs from 'bwip-js';
import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { clampInt } from '../../utils/parse.js';
import { AppError } from '../../utils/errors.js';
import { SHARP_INPUT, hexToRgb } from '../image/process.js';

// jsqr est CJS et son import par défaut n'est pas typé « appelable » : on le charge via
// createRequire avec un typage explicite (fiable en Node natif comme sous Vite).
type JsQR = (data: Uint8ClampedArray, width: number, height: number) => { data: string } | null;
const jsqrMod = createRequire(import.meta.url)('jsqr') as JsQR & { default?: JsQR };
const jsQR: JsQR = jsqrMod.default ?? jsqrMod;

/**
 * Couleur du QR code, avec le même refus explicite que les outils image.
 *
 * Cette fonction avait sa propre version du repli silencieux : un code illisible rendait la
 * couleur par défaut sans le dire. Sur un QR code c'est particulièrement traître — le
 * visiteur choisit ses couleurs pour un support précis, reçoit un code aux couleurs d'un
 * autre, et rien ne le lui signale.
 */
function normHex(v: string | undefined, def: string): string {
  const { r, g, b } = hexToRgb(v, hexToRgb(def));
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

/** Génère un QR code (URL, texte, Wi-Fi, vCard…) en PNG, couleurs et taille réglables. */
export async function generateQr(
  text: string,
  opts: { fg?: string; bg?: string; size?: number; margin?: number } = {},
): Promise<string> {
  if (!text || !text.trim()) throw new AppError('Texte ou URL requis pour le QR code.', 400);
  const buf = await QRCode.toBuffer(text, {
    width: clampInt(opts.size, 512, 64, 2000),
    margin: clampInt(opts.margin, 2, 0, 16),
    color: { dark: normHex(opts.fg, '#000000'), light: normHex(opts.bg, '#ffffff') },
    errorCorrectionLevel: 'M',
  });
  const dest = outputPath('qrcode.png');
  await writeFile(dest, buf);
  return dest;
}

const BARCODE_TYPES = new Set([
  'code128', 'code39', 'ean13', 'ean8', 'upca', 'upce', 'isbn', 'itf14', 'datamatrix', 'pdf417',
]);

/** Génère un code-barres (EAN, Code128…) en PNG via bwip-js. */
export async function generateBarcode(
  text: string,
  type: string,
  opts: { scale?: number; height?: number } = {},
): Promise<string> {
  if (!text || !text.trim()) throw new AppError('Texte/numéro requis pour le code-barres.', 400);
  const bcid = BARCODE_TYPES.has(type) ? type : 'code128';
  let buf: Buffer;
  try {
    buf = await bwipjs.toBuffer({
      bcid,
      text: text.trim(),
      scale: clampInt(opts.scale, 3, 1, 8),
      height: clampInt(opts.height, 12, 4, 50),
      includetext: true,
      textxalign: 'center',
    });
  } catch (e) {
    // Détail (message bwip-js) journalisé côté serveur uniquement ; le client
    // reçoit un message générique sans texte d'erreur brut de la librairie.
    // eslint-disable-next-line no-console
    console.error('[qr.service] barcode generation error:', e instanceof Error ? e.message : e);
    // Le message disait seulement « non conformes », ce qui laisse le visiteur deviner.
    // Les formats à longueur fixe échouent presque toujours pour la même raison : un
    // nombre de chiffres faux, ou une clé de contrôle invalide — et cette clé se calcule,
    // elle ne s'invente pas. On nomme donc l'attendu, format par format.
    const attendu: Record<string, string> = {
      ean13: '13 chiffres, dont une clé de contrôle valide en dernière position',
      ean8: '8 chiffres, dont une clé de contrôle valide en dernière position',
      upca: '12 chiffres, dont une clé de contrôle valide en dernière position',
      itf14: '14 chiffres, dont une clé de contrôle valide en dernière position',
      isbn: 'un ISBN de 10 ou 13 chiffres, clé de contrôle comprise',
    };
    const precision = attendu[bcid];
    throw new AppError(
      `Données non conformes au format ${bcid}.${precision ? ` Ce format attend ${precision}.` : ''}`,
      422,
    );
  }
  const dest = outputPath('code-barres.png');
  await writeFile(dest, buf);
  return dest;
}

/** Décode un QR code présent dans une image → contenu textuel (ou null si absent). */
export async function readQrFromImage(inputPath: string): Promise<{ content: string | null }> {
  // Aucun redimensionnement : le tampon RGBA fait quatre octets par pixel de l'image
  // d'origine, et jsQR le parcourt ensuite entièrement en JavaScript. Décodage et lecture
  // tiennent dans le même créneau — les séparer laisserait le plus coûteux dehors.
  const code = await runHeavy(async () => {
    const { data, info } = await sharp(inputPath, SHARP_INPUT)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
    return jsQR(rgba, info.width, info.height);
  });
  return { content: code?.data ?? null };
}
