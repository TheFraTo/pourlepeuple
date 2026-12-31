import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { outputPath } from '../../utils/tmp.js';
import { runHeavy } from '../../utils/concurrency.js';
import { SHARP_INPUT } from './process.js';

const toHex = (n: number): string => n.toString(16).padStart(2, '0');

export interface PaletteResult {
  colors: Array<{ hex: string; r: number; g: number; b: number }>;
}

/** Extrait une palette de couleurs dominantes → liste de couleurs (hex + RGB). */
export async function paletteColors(inputPath: string): Promise<PaletteResult> {
  // Le redimensionnement borne le tampon RENDU, pas le travail : sharp décode d'abord
  // l'image en pleine résolution. C'est ce décodage qu'il faut mettre en file.
  const { data } = await runHeavy(() => sharp(inputPath, SHARP_INPUT)
    .rotate()
    .resize(100, 100, { fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true }));

  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 2 < data.length; i += 3) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    e.count += 1;
    e.r += r;
    e.g += g;
    e.b += b;
    buckets.set(key, e);
  }
  // Les six seaux les plus peuplés sont presque toujours SIX SEAUX VOISINS : un dégradé,
  // un ciel, une peau occupent une plage continue, et découper cette plage en tranches de
  // 16 niveaux crée des voisins immédiats sans jamais les rapprocher. Mesuré sur la
  // production avec un dégradé serré : cinq couleurs rendues, dont quatre paires séparées
  // de 8 à 18 sur la somme des trois canaux — c'est-à-dire indiscernables à l'œil. Une
  // palette qui répète la même couleur ne sert à rien.
  //
  // On parcourt donc TOUS les seaux par population décroissante, et on n'en retient un que
  // s'il est assez loin de tous ceux déjà retenus. Conséquence assumée : une image qui ne
  // contient réellement que deux teintes rend deux couleurs, pas six remplissages.
  const ECART_MIN = 48;
  const candidats = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map((e) => ({ r: Math.round(e.r / e.count), g: Math.round(e.g / e.count), b: Math.round(e.b / e.count) }));

  const top: Array<{ r: number; g: number; b: number }> = [];
  for (const c of candidats) {
    if (top.length >= 6) break;
    // `every` sur une liste vide rend vrai : le premier candidat est donc toujours retenu, et
    // une image d'une seule couleur unie en rend exactement une.
    const distincte = top.every((v) => Math.abs(v.r - c.r) + Math.abs(v.g - c.g) + Math.abs(v.b - c.b) >= ECART_MIN);
    if (distincte) top.push(c);
  }
  // `top` ne peut donc être vide que si l'image n'a produit aucun pixel exploitable.
  if (top.length === 0) top.push({ r: 200, g: 200, b: 200 });

  return { colors: top.map((c) => ({ hex: `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`, r: c.r, g: c.g, b: c.b })) };
}

/** Histogramme RGB → image PNG encodée en data-URI (rendu SVG aux couleurs du site). */
export async function histogramDataUri(inputPath: string): Promise<{ dataUri: string }> {
  // Le pire cas de la plateforme : aucun redimensionnement ici, donc le tampon brut fait
  // la taille de l'image — jusqu'à environ 300 Mo pour 100 Mpx — et la boucle qui suit le
  // parcourt entièrement en JavaScript, event loop gelée. Décodage et boucle tiennent dans
  // le MÊME créneau : les séparer laisserait dehors la moitié la plus coûteuse.
  const { r, g, b } = await runHeavy(async () => {
    const { data } = await sharp(inputPath, SHARP_INPUT).rotate().removeAlpha().raw()
      .toBuffer({ resolveWithObject: true });
    const rr = new Array(256).fill(0);
    const gg = new Array(256).fill(0);
    const bb = new Array(256).fill(0);
    for (let i = 0; i + 2 < data.length; i += 3) {
      rr[data[i]!] += 1;
      gg[data[i + 1]!] += 1;
      bb[data[i + 2]!] += 1;
    }
    return { r: rr, g: gg, b: bb };
  });
  const W = 512;
  const H = 220;
  const max = Math.max(...r, ...g, ...b) || 1;
  const bars = (hist: number[], color: string): string =>
    hist
      .map((v, x) => {
        const bh = Math.round((v / max) * H);
        return bh > 0 ? `<rect x="${x * 2}" y="${H - bh}" width="2" height="${bh}" fill="${color}" opacity="0.55"/>` : '';
      })
      .join('');
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="${H}" fill="#fbf7ef"/>${bars(r, '#e0392b')}${bars(g, '#2d6a4f')}${bars(b, '#1b3a8f')}</svg>`;
  // Taille fixe (512x220) : coût borné par construction, inutile d'occuper un créneau.
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return { dataUri: `data:image/png;base64,${png.toString('base64')}` };
}

/** Image → data-URI base64 (texte), prête à coller dans du HTML/CSS. */
export async function toBase64Data(inputPath: string, mimetype: string): Promise<{ dataUri: string; mime: string }> {
  const buf = await readFile(inputPath);
  const mime = mimetype && mimetype.startsWith('image/') ? mimetype : 'application/octet-stream';
  return { dataUri: `data:${mime};base64,${buf.toString('base64')}`, mime };
}

/** LQIP : minuscule placeholder flou en data-URI (pour le chargement progressif). */
export async function lqipText(inputPath: string): Promise<string> {
  // 24x24 en sortie, mais le décodage porte l'image d'origine en pleine résolution.
  const tiny = await runHeavy(() => sharp(inputPath, SHARP_INPUT)
    .rotate()
    .resize(24, 24, { fit: 'inside' })
    .blur(2)
    .jpeg({ quality: 40 })
    .toBuffer());
  const out = outputPath('lqip.txt');
  await writeFile(
    out,
    `/* Placeholder LQIP — à afficher en fond pendant le chargement de l'image réelle */\ndata:image/jpeg;base64,${tiny.toString('base64')}\n`,
    'utf8',
  );
  return out;
}
