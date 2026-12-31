import sharp from 'sharp';
import { mapLimit, SHARP_INPUT } from './process.js';
import { runHeavy } from '../../utils/concurrency.js';
import { zipBuffers } from './_zip.js';
import { buildIco } from './_ico.js';

// Au plus N redimensionnements libvips en parallèle (un pack d'icônes = ~19 tailles : on évite
// 19 pipelines simultanés sur une petite machine).
const DERIVE_CONCURRENCY = 3;

/** Pack favicon : favicon.ico (16/32/48) + PNG (16…512) dans un ZIP. */
export async function faviconZip(inputPath: string): Promise<string> {
  const src = sharp(inputPath, SHARP_INPUT).rotate();
  const sizes = [16, 32, 48, 64, 180, 192, 512];
  // Sept redimensionnements depuis la meme source : le decodage recommence a chaque
  // taille. UN creneau pour la serie entiere, jamais un par taille.
  const pngs = await runHeavy(() => mapLimit(sizes, DERIVE_CONCURRENCY, async (s) => ({
    size: s,
    data: await src.clone().resize(s, s, { fit: 'cover' }).png().toBuffer(),
  })));
  const ico = buildIco(pngs.filter((p) => [16, 32, 48].includes(p.size)).map((p) => ({ size: p.size, png: p.data })));
  return zipBuffers(
    [
      { name: 'favicon.ico', data: ico },
      ...pngs.map((p) => ({ name: `favicon-${p.size}x${p.size}.png`, data: p.data })),
    ],
    'favicon.zip',
  );
}

/** Pack d'icônes d'application (iOS / Android / web) à toutes les tailles courantes. */
export async function appIconsZip(inputPath: string): Promise<string> {
  const src = sharp(inputPath, SHARP_INPUT).rotate();
  const sizes = [16, 32, 48, 57, 60, 72, 76, 96, 114, 120, 144, 152, 167, 180, 192, 256, 384, 512, 1024];
  // Dix-neuf tailles, donc dix-neuf decodages de l'image d'origine : c'est le pack le
  // plus lourd de la plateforme, et il ne passait par aucune file.
  const entries = await runHeavy(() => mapLimit(sizes, DERIVE_CONCURRENCY, async (s) => ({
    name: `icon-${s}x${s}.png`,
    data: await src.clone().resize(s, s, { fit: 'cover' }).png().toBuffer(),
  })));
  return zipBuffers(entries, 'app-icons.zip');
}

/** Recadrages aux formats réseaux sociaux (recadrage intelligent), livrés en ZIP. */
export async function socialCropsZip(inputPath: string): Promise<string> {
  const src = sharp(inputPath, SHARP_INPUT).rotate();
  const presets: Array<[string, number, number]> = [
    ['og-facebook-1200x630', 1200, 630],
    ['carre-1080x1080', 1080, 1080],
    ['story-1080x1920', 1080, 1920],
    ['twitter-1600x900', 1600, 900],
    ['youtube-miniature-1280x720', 1280, 720],
    ['linkedin-1200x627', 1200, 627],
  ];
  // `metadata()` rend les dimensions du FICHIER, avant application de l'orientation EXIF,
  // alors que les recadrages travaillent sur l'image redressée par `.rotate()`. Sur une photo
  // de téléphone en mode portrait (Orientation = 6) les deux sont INVERSÉES : mesuré,
  // 1920 × 1000 dans le fichier pour 1000 × 1920 à l'écran. Prendre les mauvaises trompe dans
  // les deux sens — silence sur un vrai agrandissement, alarme sur une image intacte — et
  // c'est le cas dominant de cet outil, puisque presque toute photo de téléphone est
  // orientée. `autoOrient` donne les dimensions telles que le visiteur les voit.
  const meta = await src.metadata();
  const vues = meta.autoOrient ?? meta;
  const sw = vues.width ?? 0;
  const sh = vues.height ?? 0;

  // Le recadrage intelligent analyse l'image entiere avant de couper : six passages,
  // plus couteux qu'un simple redimensionnement.
  const entries = await runHeavy(() => mapLimit(presets, DERIVE_CONCURRENCY, async ([name, w, h]) => ({
    name: `${name}.jpg`,
    data: await src
      .clone()
      .resize(w, h, { fit: 'cover', position: sharp.strategy.attention })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer(),
  })));

  // Une source plus petite que le format demandé est AGRANDIE : les six fichiers portent
  // bien les dimensions annoncées, mais l'image est floue — et rien ne le disait. Mesuré
  // : une source de 300 × 200 ressortait aux six formats, jusqu'à
  // 1080 × 1920, sans un mot. On refuse de mentir sur la qualité tout en livrant quand
  // même les fichiers : c'est au visiteur de juger si le flou lui convient.
  const agrandis = presets.filter(([, w, h]) => sw > 0 && sh > 0 && (w > sw || h > sh));
  const fichiers = [...entries];
  if (agrandis.length) {
    const lignes = [
      'Attention : votre image a été AGRANDIE pour certains formats.',
      '',
      `Image d’origine : ${sw} × ${sh} pixels.`,
      '',
      'Les formats ci-dessous sont plus grands que votre image. Ils ont été produits quand',
      'même, aux dimensions demandées, mais l’agrandissement n’invente aucun détail : ces',
      'fichiers seront plus flous que l’original.',
      '',
      ...agrandis.map(([name, w, h]) => `  • ${name}.jpg — ${w} × ${h}`),
      '',
      'Pour un résultat net, repartez d’une image d’au moins 1600 × 1920 pixels.',
      '',
    ];
    fichiers.unshift({ name: 'LISEZMOI.txt', data: Buffer.from(lignes.join('\r\n'), 'utf8') });
  }
  return zipBuffers(fichiers, 'reseaux-sociaux.zip');
}
