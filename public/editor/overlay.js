/**
 * Overlays répétés (A2.4) — filigrane / numéros de page / en-tête-pied. 100 % navigateur.
 * Aperçu sur la page 1, application à TOUTES les pages à l'export (pdf-lib).
 */
import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const MARGIN = 28; // marge en points pour numéros / en-tête-pied

const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const hexRgb = (h) => { const n = parseInt((h || '#000000').slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
};

const STR_FR = {
  close: 'Fermer', save: 'Enregistrer', privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement du PDF…', error: 'Impossible d’ouvrir ce PDF.',
  allPages: 'Appliqué à toutes les pages', text: 'Texte', size: 'Taille', color: 'Couleur',
  wmTitle: 'Filigrane', wmDiagonal: 'En diagonale', wmOpacity: 'Opacité', wmDefault: 'CONFIDENTIEL',
  pnTitle: 'Numéros de page', pnFormat: 'Format', pnPos: 'Position', pnStart: 'Commencer à',
  hfTitle: 'En-tête & pied de page', hfHeader: 'En-tête', hfFooter: 'Pied de page', hfAlign: 'Alignement',
  posTL: 'Haut gauche', posTC: 'Haut centre', posTR: 'Haut droite', posBL: 'Bas gauche', posBC: 'Bas centre', posBR: 'Bas droite',
  alignL: 'Gauche', alignC: 'Centre', alignR: 'Droite',
};
const OV_I18N = {
  en: { close: 'Close', save: 'Save', privacy: '100% in your browser — nothing is uploaded', loading: 'Loading PDF…', error: 'Could not open this PDF.', allPages: 'Applied to all pages', text: 'Text', size: 'Size', color: 'Color', wmTitle: 'Watermark', wmDiagonal: 'Diagonal', wmOpacity: 'Opacity', wmDefault: 'CONFIDENTIAL', pnTitle: 'Page numbers', pnFormat: 'Format', pnPos: 'Position', pnStart: 'Start at', hfTitle: 'Header & footer', hfHeader: 'Header', hfFooter: 'Footer', hfAlign: 'Align', posTL: 'Top left', posTC: 'Top center', posTR: 'Top right', posBL: 'Bottom left', posBC: 'Bottom center', posBR: 'Bottom right', alignL: 'Left', alignC: 'Center', alignR: 'Right' },
  es: { close: 'Cerrar', save: 'Guardar', privacy: '100 % en tu navegador — no se envía nada', loading: 'Cargando el PDF…', error: 'No se pudo abrir este PDF.', allPages: 'Aplicado a todas las páginas', text: 'Texto', size: 'Tamaño', color: 'Color', wmTitle: 'Marca de agua', wmDiagonal: 'En diagonal', wmOpacity: 'Opacidad', wmDefault: 'CONFIDENCIAL', pnTitle: 'Números de página', pnFormat: 'Formato', pnPos: 'Posición', pnStart: 'Empezar en', hfTitle: 'Encabezado y pie', hfHeader: 'Encabezado', hfFooter: 'Pie de página', hfAlign: 'Alineación', posTL: 'Arriba izquierda', posTC: 'Arriba centro', posTR: 'Arriba derecha', posBL: 'Abajo izquierda', posBC: 'Abajo centro', posBR: 'Abajo derecha', alignL: 'Izquierda', alignC: 'Centro', alignR: 'Derecha' },
  ar: { close: 'إغلاق', save: 'حفظ', privacy: '100% في متصفحك — لا يتم إرسال أي شيء', loading: 'جارٍ تحميل ملف PDF…', error: 'تعذّر فتح ملف PDF هذا.', allPages: 'يُطبَّق على جميع الصفحات', text: 'نص', size: 'الحجم', color: 'اللون', wmTitle: 'علامة مائية', wmDiagonal: 'قُطري', wmOpacity: 'الشفافية', wmDefault: 'سري', pnTitle: 'أرقام الصفحات', pnFormat: 'التنسيق', pnPos: 'الموضع', pnStart: 'يبدأ من', hfTitle: 'الترويسة والتذييل', hfHeader: 'ترويسة', hfFooter: 'تذييل', hfAlign: 'المحاذاة', posTL: 'أعلى اليسار', posTC: 'أعلى الوسط', posTR: 'أعلى اليمين', posBL: 'أسفل اليسار', posBC: 'أسفل الوسط', posBR: 'أسفل اليمين', alignL: 'يسار', alignC: 'وسط', alignR: 'يمين' },
  zh: { close: '关闭', save: '保存', privacy: '100% 在您的浏览器中完成 — 不上传任何内容', loading: '正在加载 PDF…', error: '无法打开此 PDF。', allPages: '应用于所有页面', text: '文字', size: '大小', color: '颜色', wmTitle: '水印', wmDiagonal: '对角线', wmOpacity: '不透明度', wmDefault: '机密', pnTitle: '页码', pnFormat: '格式', pnPos: '位置', pnStart: '起始于', hfTitle: '页眉和页脚', hfHeader: '页眉', hfFooter: '页脚', hfAlign: '对齐', posTL: '左上', posTC: '上中', posTR: '右上', posBL: '左下', posBC: '下中', posBR: '右下', alignL: '左', alignC: '中', alignR: '右' },
  tr: { close: 'Kapat', save: 'Kaydet', privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', loading: 'PDF yükleniyor…', error: 'Bu PDF açılamadı.', allPages: 'Tüm sayfalara uygulanır', text: 'Metin', size: 'Boyut', color: 'Renk', wmTitle: 'Filigran', wmDiagonal: 'Çapraz', wmOpacity: 'Saydamlık', wmDefault: 'GİZLİ', pnTitle: 'Sayfa numaraları', pnFormat: 'Biçim', pnPos: 'Konum', pnStart: 'Başlangıç', hfTitle: 'Üstbilgi ve altbilgi', hfHeader: 'Üstbilgi', hfFooter: 'Altbilgi', hfAlign: 'Hizalama', posTL: 'Sol üst', posTC: 'Üst orta', posTR: 'Sağ üst', posBL: 'Sol alt', posBC: 'Alt orta', posBR: 'Sağ alt', alignL: 'Sol', alignC: 'Orta', alignR: 'Sağ' },
};

const numText = (n, N, fmt) => fmt === 'n/N' ? `${n} / ${N}` : fmt === 'page-n' ? `Page ${n}` : `${n}`;

// Rastérise un texte (TOUT script : arabe avec shaping + bidi, chinois, turc İ, emoji…) en PNG via le
// canvas du navigateur — le moteur de rendu du navigateur gère le shaping/bidi que pdf-lib NE FAIT PAS
// (pdf-lib + StandardFonts est Latin-1/WinAnsi only et lèverait une exception). On l'embarque ensuite
// comme image dans le PDF. Retourne les octets PNG + dimensions en POINTS PDF + position de la ligne de base.
const RTL_RE = /[֐-ࣿיִ-ﻼ]/; // hébreu + arabe → direction de base RTL
const CANVAS_MAX = 8192; // marge sous la limite navigateur (~16384px)
export function rasterText(text, { sz, color, bold }) {
  const SS = 3; // suréchantillonnage → netteté
  const fpx = Math.max(6, sz * SS);
  const family = "'Archivo', Arial, 'Segoe UI', 'Noto Sans', sans-serif";
  const weight = bold ? '700' : '600';
  const dir = /[֐-ۿݐ-ݿࢠ-ࣿﭐ-﻿]/.test(text) ? 'rtl' : 'ltr'; // bon ordre quand l'arabe est mêlé à des chiffres/latin
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `${weight} ${fpx}px ${family}`; measure.direction = dir;
  const tw = Math.max(1, Math.ceil(measure.measureText(text).width));
  let asc = fpx * 0.92, desc = fpx * 0.42; // marge généreuse (ascendantes arabes / glyphes CJK)
  try { const m = measure.measureText(text); if (m.actualBoundingBoxAscent) asc = Math.max(asc, m.actualBoundingBoxAscent); if (m.actualBoundingBoxDescent) desc = Math.max(desc, m.actualBoundingBoxDescent); } catch { /* metrics non supportées */ }
  const padX = Math.ceil(fpx * 0.14);
  const baseline = Math.ceil(asc + fpx * 0.06);
  const cw = tw + padX * 2;
  const ch = Math.ceil(baseline + desc + fpx * 0.06);
  // Clamp aux limites du canvas : on baisse la résolution si besoin (taille logique en points inchangée).
  const k = Math.min(1, CANVAS_MAX / Math.max(cw, ch));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(cw * k)); cv.height = Math.max(1, Math.round(ch * k));
  const ctx = cv.getContext('2d'); if (k !== 1) ctx.scale(k, k);
  ctx.font = `${weight} ${fpx}px ${family}`; ctx.direction = dir;
  ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillText(text, padX, baseline);
  const b64 = cv.toDataURL('image/png').split(',')[1];
  const bin = atob(b64); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return { bytes, wPt: cw / SS, hPt: ch / SS, baselinePt: baseline / SS };
}

export async function mountOverlay(file, opts = {}) {
  const kind = opts.kind;
  const T = Object.assign({}, STR_FR, OV_I18N[opts.locale] || {});
  const fileName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const TITLES = { watermark: T.wmTitle, 'page-numbers': T.pnTitle, 'header-footer': T.hfTitle };
  const SUFFIX = { watermark: 'filigrane', 'page-numbers': 'numerote', 'header-footer': 'entete' };
  const cfg = kind === 'watermark' ? { text: T.wmDefault, opacity: 0.25, size: 48, color: '#e0392b', diagonal: true }
    : kind === 'page-numbers' ? { format: 'n', position: 'bottom-center', start: 1, size: 12, color: '#17130e' }
      : { header: '', footer: '', align: 'center', size: 11, color: '#17130e' };

  const field = (label, inner) => `<label class="ov-field"><span>${label}</span>${inner}</label>`;
  let panel = '';
  if (kind === 'watermark') {
    panel = field(T.text, `<input class="ov-in" data-k="text" type="text" value="${cfg.text}" maxlength="40"/>`)
      + field(T.wmOpacity, `<input class="ov-in" data-k="opacity" type="range" min="0.05" max="1" step="0.05" value="${cfg.opacity}"/>`)
      + field(T.size, `<input class="ov-in" data-k="size" type="number" min="8" max="200" value="${cfg.size}"/>`)
      + field(T.color, `<input class="ov-in ov-color" data-k="color" type="color" value="${cfg.color}"/>`)
      + `<label class="ov-check"><input type="checkbox" data-k="diagonal" ${cfg.diagonal ? 'checked' : ''}/> ${T.wmDiagonal}</label>`;
  } else if (kind === 'page-numbers') {
    panel = field(T.pnFormat, `<select class="ov-in" data-k="format"><option value="n">1</option><option value="n/N">1 / N</option><option value="page-n">Page 1</option></select>`)
      + field(T.pnPos, `<select class="ov-in" data-k="position">${[['top-left', T.posTL], ['top-center', T.posTC], ['top-right', T.posTR], ['bottom-left', T.posBL], ['bottom-center', T.posBC], ['bottom-right', T.posBR]].map(([v, l]) => `<option value="${v}"${v === cfg.position ? ' selected' : ''}>${l}</option>`).join('')}</select>`)
      + field(T.pnStart, `<input class="ov-in" data-k="start" type="number" min="0" value="${cfg.start}"/>`)
      + field(T.size, `<input class="ov-in" data-k="size" type="number" min="6" max="48" value="${cfg.size}"/>`)
      + field(T.color, `<input class="ov-in ov-color" data-k="color" type="color" value="${cfg.color}"/>`);
  } else {
    panel = field(T.hfHeader, `<input class="ov-in" data-k="header" type="text" maxlength="80"/>`)
      + field(T.hfFooter, `<input class="ov-in" data-k="footer" type="text" maxlength="80"/>`)
      + field(T.hfAlign, `<select class="ov-in" data-k="align"><option value="left">${T.alignL}</option><option value="center" selected>${T.alignC}</option><option value="right">${T.alignR}</option></select>`)
      + field(T.size, `<input class="ov-in" data-k="size" type="number" min="6" max="36" value="${cfg.size}"/>`)
      + field(T.color, `<input class="ov-in ov-color" data-k="color" type="color" value="${cfg.color}"/>`);
  }

  const root = elx('div', 'ed-root ov-root'); if (opts.rtl) root.dir = 'rtl';
  root.innerHTML = `
    <header class="ed-bar">
      <div class="ed-bar-l">
        <button class="ed-btn ed-close" title="${T.close}">${IC.close}</button>
        <span class="ed-title"><strong>${TITLES[kind]}</strong><span class="ed-sub">${T.allPages}</span></span>
      </div>
      <div class="ed-bar-r">
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save ov-save" title="${T.save}">${IC.save}<span>${T.save}</span></button>
      </div>
    </header>
    <div class="ed-body">
      <aside class="ov-panel">${panel}</aside>
      <main class="ed-stage"><div class="ov-page"><canvas class="ov-cv"></canvas><div class="ov-prev"></div></div></main>
    </div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const $ = (s) => root.querySelector(s);
  const stage = $('.ed-stage'), pageEl = $('.ov-page'), cv = $('.ov-cv'), prev = $('.ov-prev'), loadingEl = $('.ed-loading');

  function destroy() { document.body.style.overflow = prevOv; root.remove(); window.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') destroy(); }
  window.addEventListener('keydown', onKey);
  $('.ed-close').onclick = destroy;

  let srcBytes, pdf, pageW = 0, pageH = 0, scale = 1, total = 1;
  try { const buf = await file.arrayBuffer(); srcBytes = new Uint8Array(buf); pdf = await pdfjsLib.getDocument({ data: srcBytes.slice() }).promise; total = pdf.numPages; }
  catch (e) { loadingEl.innerHTML = `<p class="ed-err">${T.error}</p>`; return { destroy }; }

  async function renderPage() {
    const page = await pdf.getPage(1); const base = page.getViewport({ scale: 1 }); pageW = base.width; pageH = base.height;
    scale = Math.max(0.2, Math.min(1.6, Math.min((stage.clientWidth - 64) / pageW, (stage.clientHeight - 48) / pageH)));
    const vp = page.getViewport({ scale });
    cv.width = Math.floor(vp.width * DPR); cv.height = Math.floor(vp.height * DPR);
    cv.style.width = pageEl.style.width = prev.style.width = Math.floor(vp.width) + 'px';
    cv.style.height = pageEl.style.height = prev.style.height = Math.floor(vp.height) + 'px';
    const ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    renderPreview();
  }

  function renderPreview() {
    prev.innerHTML = '';
    const baseStyle = `position:absolute;color:${cfg.color};font-family:Helvetica,Arial,sans-serif;white-space:nowrap;`;
    if (kind === 'watermark') {
      if (!cfg.text) return;
      const d = elx('div'); d.textContent = cfg.text;
      d.style.cssText = baseStyle + `left:50%;top:50%;font-size:${cfg.size * scale}px;opacity:${cfg.opacity};font-weight:700;transform:translate(-50%,-50%) rotate(${cfg.diagonal ? -45 : 0}deg);`;
      prev.appendChild(d);
    } else if (kind === 'page-numbers') {
      const d = elx('div'); d.textContent = numText(cfg.start, total, cfg.format);
      const [v, h] = cfg.position.split('-'); const m = MARGIN * scale;
      let s = baseStyle + `font-size:${cfg.size * scale}px;`;
      s += v === 'top' ? `top:${m}px;` : `bottom:${m}px;`;
      s += h === 'left' ? `left:${m}px;` : h === 'right' ? `right:${m}px;` : `left:50%;transform:translateX(-50%);`;
      d.style.cssText = s; prev.appendChild(d);
    } else {
      const m = MARGIN * scale; const al = cfg.align;
      const mk = (txt, top) => { if (!txt) return; const d = elx('div'); d.textContent = txt; let s = baseStyle + `font-size:${cfg.size * scale}px;` + (top ? `top:${m}px;` : `bottom:${m}px;`); s += al === 'left' ? `left:${m}px;` : al === 'right' ? `right:${m}px;` : `left:50%;transform:translateX(-50%);`; d.style.cssText = s; prev.appendChild(d); };
      mk(cfg.header, true); mk(cfg.footer, false);
    }
  }

  // contrôles (délégation sur le panneau — capte input des champs, sélecteurs et cases)
  $('.ov-panel').addEventListener('input', (e) => {
    const el = e.target.closest('[data-k]'); if (!el) return;
    const k = el.dataset.k;
    cfg[k] = el.type === 'checkbox' ? el.checked : (el.type === 'number' || el.type === 'range') ? parseFloat(el.value) : el.value;
    renderPreview();
  });
  $('.ov-panel').addEventListener('change', (e) => { const el = e.target.closest('[data-k]'); if (el && (el.tagName === 'SELECT' || el.type === 'checkbox')) { cfg[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; renderPreview(); } });

  let saving = false;
  $('.ov-save').onclick = async () => {
    if (saving) return; saving = true; const btn = $('.ov-save'); btn.disabled = true;
    try {
      const { PDFDocument, StandardFonts, rgb, degrees } = await import('/vendor/pdf-lib/pdf-lib.esm.min.js');
      const doc = await PDFDocument.load(srcBytes); const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const font2 = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages(); const N = pages.length; const col = hexRgb(cfg.color);
      const sz = cfg.size;
      try { await document.fonts.ready; } catch { /* polices déjà prêtes */ }

      // Texte saisi (filigrane / en-tête / pied) : on tente le VECTORIEL (latin, sélectionnable) ;
      // si non encodable en WinAnsi (arabe/chinois/turc İ/emoji…), pdf-lib lève → on bascule en
      // IMAGE rendue par le canvas (shaping/bidi corrects), embarquée UNE fois (même texte partout).
      async function prep(text, bold) {
        if (!text) return null;
        const f = bold ? font : font2;
        try { f.widthOfTextAtSize(text, sz); return { mode: 'vector', f, text }; }
        catch {
          const r = rasterText(text, { sz, color: cfg.color, bold });
          return { mode: 'raster', png: await doc.embedPng(r.bytes), wPt: r.wPt, hPt: r.hPt, baselinePt: r.baselinePt };
        }
      }
      const wmR = kind === 'watermark' ? await prep(cfg.text, true) : null;
      const hdR = kind === 'header-footer' ? await prep(cfg.header, false) : null;
      const ftR = kind === 'header-footer' ? await prep(cfg.footer, false) : null;

      pages.forEach((page, i) => {
        const pw = page.getWidth(), ph = page.getHeight();
        if (kind === 'watermark') {
          if (!wmR) return; const a = cfg.diagonal ? 45 : 0, rad = a * Math.PI / 180;
          if (wmR.mode === 'vector') {
            const tw = wmR.f.widthOfTextAtSize(wmR.text, sz);
            const ox = pw / 2 - (tw / 2) * Math.cos(rad) + (sz * 0.35) * Math.sin(rad);
            const oy = ph / 2 - (tw / 2) * Math.sin(rad) - (sz * 0.35) * Math.cos(rad);
            page.drawText(wmR.text, { x: ox, y: oy, size: sz, font: wmR.f, color: rgb(...col), opacity: cfg.opacity, rotate: degrees(a) });
          } else {
            const c = Math.cos(rad), s = Math.sin(rad);
            const x = pw / 2 - (wmR.wPt / 2) * c + (wmR.hPt / 2) * s;
            const y = ph / 2 - (wmR.wPt / 2) * s - (wmR.hPt / 2) * c;
            page.drawImage(wmR.png, { x, y, width: wmR.wPt, height: wmR.hPt, rotate: degrees(a), opacity: cfg.opacity });
          }
        } else if (kind === 'page-numbers') {
          const txt = numText((cfg.start | 0) + i, N, cfg.format); const tw = font2.widthOfTextAtSize(txt, sz);
          const [v, h] = cfg.position.split('-');
          const x = h === 'left' ? MARGIN : h === 'right' ? pw - tw - MARGIN : (pw - tw) / 2;
          const y = v === 'top' ? ph - MARGIN - sz : MARGIN;
          page.drawText(txt, { x, y, size: sz, font: font2, color: rgb(...col) });
        } else {
          const place = (R, top) => {
            if (!R) return;
            const yBase = top ? ph - MARGIN - sz : MARGIN;
            if (R.mode === 'vector') {
              const tw = R.f.widthOfTextAtSize(R.text, sz);
              const x = cfg.align === 'left' ? MARGIN : cfg.align === 'right' ? pw - tw - MARGIN : (pw - tw) / 2;
              page.drawText(R.text, { x, y: yBase, size: sz, font: R.f, color: rgb(...col) });
            } else {
              const x = cfg.align === 'left' ? MARGIN : cfg.align === 'right' ? pw - R.wPt - MARGIN : (pw - R.wPt) / 2;
              page.drawImage(R.png, { x, y: yBase + R.baselinePt - R.hPt, width: R.wPt, height: R.hPt });
            }
          };
          place(hdR, true); place(ftR, false);
        }
      });
      const bytes = await doc.save(); const blob = new Blob([bytes], { type: 'application/pdf' }); const url = URL.createObjectURL(blob);
      const a = elx('a'); a.href = url; a.download = `${fileName}-${SUFFIX[kind]}.pdf`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { console.error('overlay export', e); alert(T.error); }
    finally { saving = false; $('.ov-save').disabled = false; }
  };

  let rT; window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(renderPage, 150); });
  await renderPage(); loadingEl.remove();
  return { destroy };
}
