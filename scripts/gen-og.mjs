import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const b64 = (p) => readFileSync(p).toString('base64');
const fraunces = b64('public/fonts/fraunces-var.woff2');
const archivo = b64('public/fonts/archivo-var.woff2');
const HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
const heart = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor" style="display:block"><path d="${HEART}"/></svg>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Fraunces';src:url(data:font/woff2;base64,${fraunces}) format('woff2');font-weight:100 900;font-display:block}
@font-face{font-family:'Archivo';src:url(data:font/woff2;base64,${archivo}) format('woff2');font-weight:100 900;font-display:block}
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#fbf7ef;color:#17130e;font-family:'Archivo',sans-serif;overflow:hidden;position:relative}
.tri{display:flex;height:12px}.tri i{flex:1}
.wrap{padding:64px 74px;position:relative;z-index:2}
.brand{display:flex;align-items:center;gap:16px;font-family:'Fraunces';font-weight:900;font-size:36px;letter-spacing:-.01em}
.brand .h{width:42px;height:42px;color:#1b3a8f}
.kick{margin-top:54px;color:#e0392b;font-weight:800;letter-spacing:.22em;font-size:22px;text-transform:uppercase}
.title{font-family:'Fraunces';font-weight:900;font-size:94px;line-height:.95;margin-top:16px;letter-spacing:-.025em}
.sub{margin-top:30px;font-size:29px;color:#5c5750;max-width:870px;line-height:1.35}
.tags{position:absolute;bottom:56px;left:74px;display:flex;gap:13px;z-index:2}
.tag{border:1.5px solid #17130e;padding:9px 17px;font-weight:700;font-size:19px}
.wm{position:absolute;right:-26px;bottom:-54px;width:380px;height:380px;color:#1b3a8f;opacity:.06;z-index:1}
</style></head><body>
<div class="tri"><i style="background:#1b3a8f"></i><i style="background:#fbf7ef"></i><i style="background:#e0392b"></i></div>
<div class="wrap">
  <div class="brand"><span class="h">${heart}</span><span><span style="color:#1b3a8f">Pour</span><span style="color:#17130e">Le</span><span style="color:#e0392b">Peuple</span><span style="color:#8a8076;font-weight:600">.fr</span></span></div>
  <div class="kick">Des outils pour tous</div>
  <div class="title">Vos fichiers, <span style="color:#1b3a8f">libres</span>.<br>Vos données, <span style="color:#e0392b">à vous</span>.</div>
  <div class="sub">100 outils libres pour vos PDF, images &amp; fichiers — gratuits, rapides, sans inscription ni traçage.</div>
</div>
<div class="tags"><span class="tag">PDF</span><span class="tag">Image</span><span class="tag">QR &amp; codes</span><span class="tag">Confidentialité</span><span class="tag">Audio</span></div>
<div class="wm">${heart}</div>
</body></html>`;
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })).newPage();
await p.setContent(html, { waitUntil: 'load' });
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(300);
await p.screenshot({ path: 'public/og.png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
await b.close();
console.log('og.png généré');
