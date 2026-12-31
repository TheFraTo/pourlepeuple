/** Test SEO Z4 : maillage + mots-clés rendus, sitemap lastmod/priority, robots, schema keywords. */
import { buildApp } from '../src/app.js';
const app = await buildApp();
await app.ready();
const get = async (u: string) => (await app.inject({ method: 'GET', url: u, headers: { accept: 'text/html' } })).body;

const fr = await get('/pdf/compresser');
const ar = await get('/ar/pdf/daght-pdf');
const zh = await get('/zh/pdf/yasuo-pdf');
const tr = await get('/tr/pdf/pdf-sikistir');
const robots = (await app.inject({ method: 'GET', url: '/robots.txt' })).body;
const sm = (await app.inject({ method: 'GET', url: '/sitemap.xml' })).body;

const ck = (c: boolean) => (c ? '✅' : '❌');
console.log('FR  outils similaires  ', ck(fr.includes('Outils similaires')));
console.log('FR  recherches assoc.  ', ck(fr.includes('Recherches associées')));
console.log('FR  lien outil voisin  ', ck(/href="\/pdf\/(fusionner|diviser)"/.test(fr)));
console.log('FR  chip mot-clé        ', ck(/compresser pdf|réduire/i.test(fr)));
console.log('FR  schema keywords     ', ck(/"keywords":"[^"]+pdf/i.test(fr)));
console.log('AR  أدوات مشابهة        ', ck(ar.includes('أدوات مشابهة')), '| recherches', ck(ar.includes('عمليات بحث ذات صلة')));
console.log('AR  lien /ar/pdf/       ', ck(/href="\/ar\/pdf\//.test(ar)));
console.log('ZH  相关工具            ', ck(zh.includes('相关工具')), '| 相关搜索', ck(zh.includes('相关搜索')));
console.log('TR  Benzer araçlar      ', ck(tr.includes('Benzer araçlar')), '| İlgili aramalar', ck(tr.includes('İlgili aramalar')));
console.log('robots Disallow /admin  ', ck(robots.includes('Disallow: /admin')), '| /api', ck(robots.includes('Disallow: /api/')));
console.log('sitemap <lastmod>       ', ck(sm.includes('<lastmod>2026-06-05</lastmod>')));
console.log('sitemap <priority>1.0   ', ck(sm.includes('<priority>1.0</priority>')), '| 0.7', ck(sm.includes('<priority>0.7</priority>')), '| 0.3', ck(sm.includes('<priority>0.3</priority>')));

// compter liens internes sortants sur une page outil FR (maillage)
const internalLinks = (fr.match(/href="\/(pdf|image|qr|confidentialite|texte|audio|ia)\//g) || []).length;
console.log('FR  liens internes sortants sur page outil :', internalLinks);
await app.close();
