/** Z6 — génère le favicon « cœur bleu » + variantes + webmanifest. */
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { buildIco } from '../src/services/image/_ico.js';

const HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
const BLEU = '#1b3a8f';
const PAPER = '#fbf7ef';

// Favicon navigateur : carré crème arrondi + cœur bleu.
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${PAPER}"/><path transform="translate(2.2 2) scale(1.15)" d="${HEART}" fill="${BLEU}"/></svg>`;
// Apple / PWA : pleine page (iOS applique son propre masque arrondi).
const squareSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${PAPER}"/><path transform="translate(2.2 2) scale(1.15)" d="${HEART}" fill="${BLEU}"/></svg>`;

const render = (svg: string, size: number) => sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();

writeFileSync('public/favicon.svg', faviconSvg);
const ico16 = await render(faviconSvg, 16);
const ico32 = await render(faviconSvg, 32);
const ico48 = await render(faviconSvg, 48);
writeFileSync('public/favicon.ico', buildIco([{ size: 16, png: ico16 }, { size: 32, png: ico32 }, { size: 48, png: ico48 }]));
writeFileSync('public/apple-touch-icon.png', await render(squareSvg, 180));
writeFileSync('public/icon-192.png', await render(squareSvg, 192));
writeFileSync('public/icon-512.png', await render(squareSvg, 512));
writeFileSync('public/site.webmanifest', JSON.stringify({
  name: 'pour le peuple', short_name: 'pourlepeuple',
  icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  theme_color: PAPER, background_color: PAPER, display: 'standalone', start_url: '/',
}, null, 2));

// aperçu 128px pour contrôle visuel
writeFileSync('tmp/favicon-preview.png', await render(faviconSvg, 128));
console.log('✅ favicon généré : favicon.svg, favicon.ico (16/32/48), apple-touch-icon (180), icon-192/512, site.webmanifest');
