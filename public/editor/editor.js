/**
 * Éditeur visuel PDF — chargé à la demande. 100 % navigateur (rien n'est envoyé).
 * L1 visualiseur · L2 calque+sélection · L3 outils contenu (texte/image/formes/surlignage/dessin)
 * L4 (à venir) export pdf-lib.
 */
import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
import { trapFocus } from '/focus-trap.js';
import { bindVisualViewport, keepFocusVisible } from '/editor/viewport.js';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';

const DPR = Math.min(window.devicePixelRatio || 1, 2);
const MIN = 6;
const HL = '#ffe14d'; // surligneur jaune

const STR_FR = {
  title: 'Éditeur visuel', subtitle: 'Modifier PDF', close: 'Fermer', save: 'Enregistrer', soon: 'bientôt',
  fit: 'Ajuster', zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière', prev: 'Page précédente', next: 'Page suivante',
  undo: 'Annuler', redo: 'Rétablir', select: 'Sélectionner', text: 'Texte', image: 'Image', rect: 'Rectangle',
  ellipse: 'Ellipse', line: 'Ligne', highlight: 'Surligner', draw: 'Dessin libre', del: 'Supprimer',
  color: 'Couleur', size: 'Taille', thickness: 'Épaisseur', newtext: 'Votre texte',
  sign: 'Signature', sgTitle: 'Votre signature', sgDraw: 'Dessiner', sgType: 'Taper', sgImport: 'Importer', sgPh: 'Tapez votre nom', sgClear: 'Effacer', sgPlace: 'Placer', sgCancel: 'Annuler', sgHint: 'Rien n’est envoyé — tout reste sur votre appareil.',
  redact: 'Caviarder', redactHint: 'Le contenu sous les zones noires sera définitivement supprimé à l’enregistrement.',
  crop: 'Rogner', cropHint: 'Le recadrage s’applique à toutes les pages.',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement du PDF…', error: 'Impossible d’ouvrir ce PDF.',
};

// Chaînes de la signature par langue (auto-contenu — fusionné via opts.locale).
const SIGN_I18N = {
  en: { sign: 'Signature', sgTitle: 'Your signature', sgDraw: 'Draw', sgType: 'Type', sgImport: 'Import', sgPh: 'Type your name', sgClear: 'Clear', sgPlace: 'Place', sgCancel: 'Cancel', sgHint: 'Nothing is uploaded — it all stays on your device.', redact: 'Redact', redactHint: 'Content under the black areas will be permanently removed when you save.', crop: 'Crop', cropHint: 'Cropping applies to all pages.', thickness: 'Thickness' },
  es: { sign: 'Firma', sgTitle: 'Tu firma', sgDraw: 'Dibujar', sgType: 'Escribir', sgImport: 'Importar', sgPh: 'Escribe tu nombre', sgClear: 'Borrar', sgPlace: 'Colocar', sgCancel: 'Cancelar', sgHint: 'No se envía nada: todo permanece en tu dispositivo.', redact: 'Censurar', redactHint: 'El contenido bajo las zonas negras se eliminará de forma permanente al guardar.', crop: 'Recortar', cropHint: 'El recorte se aplica a todas las páginas.', thickness: 'Grosor' },
  ar: { sign: 'التوقيع', sgTitle: 'توقيعك', sgDraw: 'ارسم', sgType: 'اكتب', sgImport: 'استيراد', sgPh: 'اكتب اسمك', sgClear: 'مسح', sgPlace: 'إدراج', sgCancel: 'إلغاء', sgHint: 'لا يتم إرسال أي شيء — كل شيء يبقى على جهازك.', redact: 'حجب', redactHint: 'سيُحذف المحتوى الموجود أسفل المناطق السوداء نهائيًا عند الحفظ.', crop: 'اقتصاص', cropHint: 'ينطبق الاقتصاص على جميع الصفحات.', thickness: 'السماكة' },
  zh: { sign: '签名', sgTitle: '您的签名', sgDraw: '手写', sgType: '输入', sgImport: '导入', sgPh: '输入您的姓名', sgClear: '清除', sgPlace: '放置', sgCancel: '取消', sgHint: '不上传任何内容 — 一切都保留在您的设备上。', redact: '涂黑', redactHint: '保存时，黑色区域下方的内容将被永久删除。', crop: '裁剪', cropHint: '裁剪将应用于所有页面。', thickness: '粗细' },
  tr: { sign: 'İmza', sgTitle: 'İmzanız', sgDraw: 'Çiz', sgType: 'Yaz', sgImport: 'İçe aktar', sgPh: 'Adınızı yazın', sgClear: 'Temizle', sgPlace: 'Yerleştir', sgCancel: 'İptal', sgHint: 'Hiçbir şey gönderilmez — her şey cihazınızda kalır.', redact: 'Karart', redactHint: 'Kaydederken siyah alanların altındaki içerik kalıcı olarak silinir.', crop: 'Kırp', cropHint: 'Kırpma tüm sayfalara uygulanır.', thickness: 'Kalınlık' },
};

const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20), minus: svg('<path d="M5 12h14"/>', 20), plus: svg('<path d="M12 5v14M5 12h14"/>', 20),
  fit: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 20), prev: svg('<path d="M15 18l-6-6 6-6"/>', 20), next: svg('<path d="M9 6l6 6-6 6"/>', 20),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
  undo: svg('<path d="M9 14l-4-4 4-4"/><path d="M5 10h10a5 5 0 0 1 0 10h-3"/>'), redo: svg('<path d="M15 14l4-4-4-4"/><path d="M19 10H9a5 5 0 0 0 0 10h3"/>'),
  cursor: svg('<path d="M5 3l6 16 2-7 7-2z"/>'), text: svg('<path d="M5 5h14M12 5v14M9 19h6"/>'),
  image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5L5 20"/>'),
  rect: svg('<rect x="4" y="6" width="16" height="12" rx="1"/>'), ellipse: svg('<ellipse cx="12" cy="12" rx="9" ry="6"/>'),
  line: svg('<path d="M4 20L20 4"/>'), hl: svg('<path d="M4 20h16M6 16l8-9 3 3-8 9H6z"/>'), draw: svg('<path d="M3 21c3 0 4-2 6-6s4-9 7-9 2 4-1 7-5 4-5 6 2 2 4 1"/>'),
  trash: svg('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m1 0v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7"/>'),
  sign: svg('<path d="M2 16c3 1.5 5-1 6.5-5S11 4 12.5 5s0 5 1.5 6 3-.5 4.5-.5"/><path d="M15 19h6"/>'),
  redact: svg('<rect x="3.5" y="8" width="17" height="8" rx="1" fill="currentColor"/>'),
  crop: svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>'),
  thick: svg('<path d="M4 6h16" stroke-width="1.5"/><path d="M4 12h16" stroke-width="3"/><path d="M4 18h16" stroke-width="4.5"/>'),
};

const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DRAGTOOLS = { rect: 1, ellipse: 1, highlight: 1, redact: 1 };
let UID = 0;

// Rogne un canvas à la zone non-transparente → { src(PNG), w, h } (pour la signature dessinée/tapée).
function trimCanvas(cv) {
  const w = cv.width, h = cv.height; if (!w || !h) return null;
  let data; try { data = cv.getContext('2d').getImageData(0, 0, w, h).data; } catch { return { src: cv.toDataURL('image/png'), w, h }; }
  let minx = w, miny = h, maxx = -1, maxy = -1;
  for (let y = 0; y < h; y++) { const row = y * w * 4; for (let x = 0; x < w; x++) { if (data[row + x * 4 + 3] > 8) { if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; } } }
  if (maxx < 0) return null;
  const pad = Math.round(Math.min(w, h) * 0.04) + 2;
  minx = Math.max(0, minx - pad); miny = Math.max(0, miny - pad); maxx = Math.min(w - 1, maxx + pad); maxy = Math.min(h - 1, maxy + pad);
  const cw = maxx - minx + 1, ch = maxy - miny + 1;
  const o = elx('canvas'); o.width = cw; o.height = ch; o.getContext('2d').drawImage(cv, minx, miny, cw, ch, 0, 0, cw, ch);
  return { src: o.toDataURL('image/png'), w: cw, h: ch };
}

export async function mountEditor(file, opts = {}) {
  const T = Object.assign({}, STR_FR, opts.strings || {}, SIGN_I18N[opts.locale] || {});
  const fileName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const root = elx('div', 'ed-root'); if (opts.rtl) root.dir = 'rtl';
  const toolBtn = (t, ic) => `<button class="ed-tool" data-tool="${t}" title="${T[t]}">${ic}</button>`;
  root.innerHTML = `
    <header class="ed-bar">
      <div class="ed-bar-l">
        <button class="ed-btn ed-close" title="${T.close}">${IC.close}</button>
        <span class="ed-title"><strong>${T.title}</strong><span class="ed-sub">${T.subtitle}</span></span>
      </div>
      <div class="ed-bar-c">
        <button class="ed-btn" data-act="prev" title="${T.prev}">${IC.prev}</button>
        <span class="ed-pageind"><input class="ed-pagenum" type="text" value="1" inputmode="numeric"/> / <span class="ed-pagecount">?</span></span>
        <button class="ed-btn" data-act="next" title="${T.next}">${IC.next}</button>
        <span class="ed-sep"></span>
        <button class="ed-btn" data-act="zout" title="${T.zoomOut}">${IC.minus}</button><span class="ed-zoom">100%</span><button class="ed-btn" data-act="zin" title="${T.zoomIn}">${IC.plus}</button>
        <button class="ed-btn" data-act="fit" title="${T.fit}">${IC.fit}</button>
      </div>
      <div class="ed-bar-r">
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save" title="${T.save}">${IC.save}<span>${T.save}</span></button>
      </div>
    </header>
    <div class="ed-tools">
      <button class="ed-btn" data-act="undo" title="${T.undo}" disabled>${IC.undo}</button>
      <button class="ed-btn" data-act="redo" title="${T.redo}" disabled>${IC.redo}</button>
      <span class="ed-sep"></span>
      <button class="ed-tool is-active" data-tool="select" title="${T.select}">${IC.cursor}</button>
      ${toolBtn('text', IC.text)}${toolBtn('image', IC.image)}
      <button class="ed-btn ed-signbtn" data-act="sign" title="${T.sign}">${IC.sign}<span>${T.sign}</span></button>
      <span class="ed-sep"></span>
      ${toolBtn('rect', IC.rect)}${toolBtn('ellipse', IC.ellipse)}${toolBtn('line', IC.line)}
      <span class="ed-sep"></span>
      ${toolBtn('highlight', IC.hl)}${toolBtn('draw', IC.draw)}${toolBtn('redact', IC.redact)}${toolBtn('crop', IC.crop)}
      <span class="ed-sep"></span>
      <span class="ed-props">
        <input class="ed-color" type="color" value="#e0392b" title="${T.color}"/>
        <input class="ed-size" type="number" min="1" max="240" value="16" title="${T.size}"/>
        <span class="ed-thickbox" title="${T.thickness}">${IC.thick}<input class="ed-thick" type="number" min="1" max="60" value="3" title="${T.thickness}"/></span>
      </span>
      <span class="ed-sep"></span>
      <button class="ed-btn ed-del" data-act="del" title="${T.del}" disabled>${IC.trash}</button>
      <input class="ed-imgfile" type="file" accept="image/*" hidden/>
    </div>
    <div class="ed-body"><aside class="ed-thumbs"></aside><main class="ed-stage"><div class="ed-stage-inner"></div></main></div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  // Mobile : suit le clavier virtuel (modale de signature, saisie de texte sur la page).
  const unbindVV = bindVisualViewport(root);
  const unbindFocus = keepFocusVisible(root, '.ed-sign-name, .ed-obj-text.is-edit, .ed-pagenum');

  const $ = (s) => root.querySelector(s);
  const thumbsEl = $('.ed-thumbs'), stageInner = $('.ed-stage-inner'), zoomEl = $('.ed-zoom');
  const pageNumInput = $('.ed-pagenum'), pageCountEl = $('.ed-pagecount'), loadingEl = $('.ed-loading');
  const colorIn = $('.ed-color'), sizeIn = $('.ed-size'), thickIn = $('.ed-thick'), thickBox = $('.ed-thickbox'), imgFile = $('.ed-imgfile');

  const state = { pdf: null, page: 1, scale: 1, fit: true, rendering: false, tool: 'select', sel: null, editing: null, srcBytes: null, cropBox: null, style: { color: '#e0392b', size: 16, thickness: 3 } };
  const model = {};
  const undo = [], redo = [];
  let signOpen = false;
  let releaseTrap = null;
  const objs = (n = state.page) => (model[n] || (model[n] = []));
  const find = (id) => objs().find((o) => o.id === id);

  function snapshot() { undo.push(clone(model)); if (undo.length > 80) undo.shift(); redo.length = 0; refreshBtns(); }
  function refreshBtns() { $('[data-act="undo"]').disabled = !undo.length; $('[data-act="redo"]').disabled = !redo.length; $('.ed-del').disabled = !state.sel; }
  function applyState(s) { commitEdit(); for (const k of Object.keys(model)) delete model[k]; Object.assign(model, clone(s)); state.sel = null; renderOverlay(); refreshBtns(); }
  function doUndo() { commitEdit(); if (!undo.length) return; redo.push(clone(model)); applyState(undo.pop()); }
  function doRedo() { commitEdit(); if (!redo.length) return; undo.push(clone(model)); applyState(redo.pop()); }
  function destroy() { try { state.pdf && state.pdf.destroy(); } catch {} if (releaseTrap) { releaseTrap(); releaseTrap = null; } unbindFocus(); unbindVV(); document.body.style.overflow = prevOv; root.remove(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); }

  let pdf;
  try { const buf = await file.arrayBuffer(); state.srcBytes = new Uint8Array(buf); pdf = await pdfjsLib.getDocument({ data: state.srcBytes.slice() }).promise; state.pdf = pdf; }
  catch (e) { loadingEl.innerHTML = `<p class="ed-err">${T.error}</p><button class="ed-btn ed-close2">${T.close}</button>`; loadingEl.querySelector('.ed-close2').onclick = destroy; return { destroy }; }
  pageCountEl.textContent = String(pdf.numPages);

  // ── Rendu page ──
  let layer = null, pageW = 0, pageH = 0;
  async function renderPage() {
    if (state.rendering) return; state.rendering = true; commitEdit();
    try {
      const page = await pdf.getPage(state.page);
      const base = page.getViewport({ scale: 1 }); pageW = base.width; pageH = base.height;
      const vp = page.getViewport({ scale: state.scale });
      let wrap = stageInner.querySelector('.ed-page');
      if (!wrap) { wrap = elx('div', 'ed-page'); wrap.innerHTML = '<canvas class="ed-cv"></canvas><div class="ed-layer"></div>'; stageInner.appendChild(wrap); }
      const cv = wrap.querySelector('.ed-cv'); layer = wrap.querySelector('.ed-layer');
      cv.width = Math.floor(vp.width * DPR); cv.height = Math.floor(vp.height * DPR);
      cv.style.width = wrap.style.width = layer.style.width = `${Math.floor(vp.width)}px`;
      cv.style.height = wrap.style.height = layer.style.height = `${Math.floor(vp.height)}px`;
      const ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      zoomEl.textContent = `${Math.round(state.scale * 100)}%`; pageNumInput.value = String(state.page);
      renderOverlay(); highlightThumb();
    } catch (e) {
      console.error('renderPage', e); toast(T.error);
    } finally {
      // Toujours réinitialiser : sinon un échec de rendu verrouille définitivement le visualiseur.
      state.rendering = false;
    }
  }

  // ── Calque ──
  function renderOverlay() {
    if (!layer) return; layer.innerHTML = ''; layer.style.pointerEvents = 'auto'; const sc = state.scale;
    layer.style.cursor = state.tool === 'select' ? 'default' : (state.tool === 'text' ? 'text' : 'crosshair');
    for (const o of objs()) {
      const d = elx('div', 'ed-obj ed-obj-' + o.type); d.dataset.id = o.id;
      const sw = Math.max(1, (o.size || 2) * sc);
      if (o.type === 'line') {
        const x1 = o.x1 * sc, y1 = o.y1 * sc, x2 = o.x2 * sc, y2 = o.y2 * sc, pad = 9;
        const minx = Math.min(x1, x2), miny = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
        Object.assign(d.style, { left: (minx - pad) + 'px', top: (miny - pad) + 'px', width: (w + 2 * pad) + 'px', height: (h + 2 * pad) + 'px' });
        const ax = x1 - minx + pad, ay = y1 - miny + pad, bx = x2 - minx + pad, by = y2 - miny + pad;
        d.innerHTML = `<svg width="${w + 2 * pad}" height="${h + 2 * pad}" style="display:block;overflow:visible"><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${o.color}" stroke-width="${sw}" stroke-linecap="round"/></svg>`;
        if (o.id === state.sel) { d.classList.add('is-sel'); for (const [hn, hx, hy] of [['p1', ax, ay], ['p2', bx, by]]) { const s = elx('span', 'ed-h ed-h-pt'); s.dataset.h = hn; s.style.left = (hx - 6) + 'px'; s.style.top = (hy - 6) + 'px'; d.appendChild(s); } }
        layer.appendChild(d); continue;
      }
      Object.assign(d.style, { left: o.x * sc + 'px', top: o.y * sc + 'px', width: o.w * sc + 'px', height: o.h * sc + 'px' });
      if (o.type === 'rect' || o.type === 'ellipse') { d.style.border = `${sw}px solid ${o.color}`; if (o.type === 'ellipse') d.style.borderRadius = '50%'; }
      else if (o.type === 'highlight') { d.style.background = hexA(o.color || HL, 0.4); d.style.mixBlendMode = 'multiply'; }
      else if (o.type === 'redact') { d.style.background = '#000'; }
      else if (o.type === 'text') {
        Object.assign(d.style, { height: 'auto', minHeight: (o.size * 1.25 * sc) + 'px', color: o.color, fontSize: (o.size * sc) + 'px', fontFamily: 'Archivo,system-ui,sans-serif', fontWeight: '600', lineHeight: '1.25', padding: '2px 3px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflow: 'hidden' });
        d.textContent = o.text || '';
        if (o.id === state.editing) {
          d.contentEditable = 'true'; d.classList.add('is-edit');
          // Anti-zoom iOS : Safari zoome la fenêtre quand on focalise un champ dont la police < 16px
          // (et on reste bloqué zoomé). On force une police EFFECTIVE de 16px → iOS ne zoome plus,
          // et on compense par un scale CSS (origine haut-gauche) → la taille AFFICHÉE reste identique.
          const realPx = o.size * sc;
          if (realPx < 16) { const f = realPx / 16; d.style.fontSize = '16px'; d.style.width = (o.w * sc / f) + 'px'; d.style.transformOrigin = 'top left'; d.style.transform = `scale(${f})`; }
        }
      } else if (o.type === 'image') { d.innerHTML = `<img src="${o.src}" draggable="false" style="width:100%;height:100%;display:block;object-fit:fill"/>`; }
      else if (o.type === 'draw') { const w = o.w * sc, h = o.h * sc; d.innerHTML = `<svg width="${w}" height="${h}" style="display:block;overflow:visible"><polyline points="${o.points.map((p) => `${p[0] * w},${p[1] * h}`).join(' ')}" fill="none" stroke="${o.color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
      if (o.id === state.sel && o.id !== state.editing) { d.classList.add('is-sel'); for (const hh of ['nw', 'ne', 'se', 'sw']) { const s = elx('span', 'ed-h ed-h-' + hh); s.dataset.h = hh; d.appendChild(s); } }
      layer.appendChild(d);
      if (o.type === 'text') o.h = d.offsetHeight / sc;
      if (o.id === state.editing) { const dd = d; try { const r = document.createRange(); r.selectNodeContents(dd); const s = getSelection(); s.removeAllRanges(); s.addRange(r); dd.focus(); } catch (e) {} }
    }
    refreshBtns();
    renderCrop();
  }
  function renderCrop() {
    if (!layer) return;
    const old = layer.querySelector('.ed-crop'); if (old) old.remove();
    if (state.tool !== 'crop' || !state.cropBox) return;
    const sc = state.scale, cb = state.cropBox;
    const cdiv = elx('div', 'ed-crop');
    Object.assign(cdiv.style, { left: cb.x * sc + 'px', top: cb.y * sc + 'px', width: cb.w * sc + 'px', height: cb.h * sc + 'px' });
    cdiv.innerHTML = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => `<span class="ed-crop-h ed-crop-${h}" data-ch="${h}"></span>`).join('');
    layer.appendChild(cdiv);
    const startDrag = (e, mode, h) => {
      e.preventDefault(); e.stopPropagation();
      if (e.pointerId != null) { try { cdiv.setPointerCapture(e.pointerId); } catch {} }
      const pid = e.pointerId, sx = e.clientX, sy = e.clientY, o = { ...state.cropBox };
      const mv = (ev) => {
        const dx = (ev.clientX - sx) / state.scale, dy = (ev.clientY - sy) / state.scale;
        let x = o.x, y = o.y, w = o.w, ht = o.h;
        if (mode === 'move') { x = clamp(o.x + dx, 0, pageW - o.w); y = clamp(o.y + dy, 0, pageH - o.h); }
        else {
          if (h.includes('e')) w = clamp(o.w + dx, 24, pageW - o.x);
          if (h.includes('s')) ht = clamp(o.h + dy, 24, pageH - o.y);
          if (h.includes('w')) { w = clamp(o.w - dx, 24, o.x + o.w); x = o.x + o.w - w; }
          if (h.includes('n')) { ht = clamp(o.h - dy, 24, o.y + o.h); y = o.y + o.h - ht; }
        }
        state.cropBox = { x, y, w, h: ht }; renderCrop();
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (pid != null) { try { cdiv.releasePointerCapture(pid); } catch {} } };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    };
    cdiv.addEventListener('pointerdown', (e) => { const hd = e.target.closest('.ed-crop-h'); startDrag(e, hd ? 'resize' : 'move', hd && hd.dataset.ch); });
  }
  function commitEdit() { if (!state.editing || !layer) return; const id = state.editing; const d = layer.querySelector(`.ed-obj[data-id="${id}"]`); const o = find(id); if (d && o) o.text = d.innerText.replace(/\n$/, ''); state.editing = null; if (o && o.type === 'text' && !(o.text || '').trim()) { const a = objs(); const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); if (state.sel === id) state.sel = null; } }
  function select(id) { if (id !== state.editing) commitEdit(); state.sel = id; renderOverlay(); }
  function deleteSel() { if (!state.sel) return; commitEdit(); snapshot(); const a = objs(); const i = a.findIndex((o) => o.id === state.sel); if (i >= 0) a.splice(i, 1); state.sel = null; renderOverlay(); }
  // Focus SYNCHRONE de la zone texte en édition — DOIT être appelé dans un geste utilisateur (pointerup/dblclick)
  // pour qu'iOS ouvre le clavier (un focus différé en rAF ne l'ouvre pas).
  function focusEditing() { if (!state.editing || !layer) return; const d = layer.querySelector(`.ed-obj[data-id="${state.editing}"]`); if (!d) return; try { d.focus(); const r = document.createRange(); r.selectNodeContents(d); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} }
  // Affiche le bon réglage selon le contexte : taille de police (texte) vs épaisseur (formes).
  function updateProps() { const creating = state.tool === 'text' || state.tool === 'rect' || state.tool === 'ellipse' || state.tool === 'line' || state.tool === 'draw'; const o = state.sel && find(state.sel); const t = creating ? state.tool : (o ? o.type : null); const isText = t === 'text'; const isShape = t === 'rect' || t === 'ellipse' || t === 'line' || t === 'draw'; if (sizeIn) sizeIn.style.display = isText ? '' : 'none'; if (thickBox) thickBox.style.display = isShape ? '' : 'none'; if (!creating && o && isText) sizeIn.value = o.size; if (!creating && o && isShape) thickIn.value = o.size; }

  // ── Pointeur ──
  let drag = null;
  const pt = (e) => { const r = layer.getBoundingClientRect(); return { x: (e.clientX - r.left) / state.scale, y: (e.clientY - r.top) / state.scale }; };
  function onDown(e) {
    if (e.button) return; if (e.target.isContentEditable) return;
    const handle = e.target.closest('.ed-h'), objEl = e.target.closest('.ed-obj'), p = pt(e);
    if (handle && objEl) { const o = find(objEl.dataset.id); snapshot(); drag = (handle.dataset.h === 'p1' || handle.dataset.h === 'p2') ? { mode: 'endpoint', id: o.id, h: handle.dataset.h } : { mode: 'resize', id: o.id, h: handle.dataset.h, sx: p.x, sy: p.y, orig: { x: o.x, y: o.y, w: o.w, h: o.h } }; }
    else if (objEl && state.tool === 'select') { const o = find(objEl.dataset.id); select(o.id); snapshot(); drag = o.type === 'line' ? { mode: 'move-line', id: o.id, sx: p.x, sy: p.y, orig: { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2 } } : { mode: 'move', id: o.id, sx: p.x, sy: p.y, orig: { x: o.x, y: o.y }, editId: o.type === 'text' ? o.id : null }; }
    else if (state.tool === 'line') { commitEdit(); snapshot(); const o = { id: 'o' + (++UID), type: 'line', x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: state.style.color, size: state.style.thickness }; objs().push(o); state.sel = o.id; drag = { mode: 'line-create', id: o.id }; }
    else if (state.tool === 'text') { commitEdit(); snapshot(); const o = { id: 'o' + (++UID), type: 'text', x: p.x, y: p.y, w: 180, h: state.style.size * 1.6, text: '', color: state.style.color, size: state.style.size }; objs().push(o); state.sel = o.id; state.editing = o.id; state.tool = 'select'; root.querySelectorAll('.ed-tool').forEach((b) => b.classList.toggle('is-active', b.dataset.tool === 'select')); renderOverlay(); updateProps(); window.addEventListener('pointerup', focusEditing, { once: true }); return; }
    else if (state.tool === 'draw') { snapshot(); drag = { mode: 'draw', pts: [[p.x, p.y]], id: 'o' + (++UID) }; }
    else if (DRAGTOOLS[state.tool]) { commitEdit(); snapshot(); const isHl = state.tool === 'highlight'; const o = { id: 'o' + (++UID), type: state.tool, x: p.x, y: p.y, w: 0, h: 0, color: isHl ? colorIsYellowy() : state.style.color, size: isHl ? 0 : state.style.thickness }; objs().push(o); state.sel = o.id; drag = { mode: 'create', id: o.id, sx: p.x, sy: p.y, type: state.tool }; }
    else { select(null); return; }
    // Capture du pointeur (tactile) sur le calque : garde le suivi quand le doigt sort de l'élément.
    if (layer && e.pointerId != null) { try { layer.setPointerCapture(e.pointerId); drag && (drag.pid = e.pointerId); } catch {} }
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); e.preventDefault();
  }
  function colorIsYellowy() { return HL; }
  function onMove(e) {
    if (!drag) return; const p = pt(e);
    if (drag.mode === 'draw') { drag.pts.push([p.x, p.y]); drawPreview(drag.pts); return; }
    const o = find(drag.id); if (!o) return;
    if (drag.mode === 'line-create' || drag.mode === 'endpoint') {
      const movP1 = drag.mode === 'endpoint' && drag.h === 'p1';
      const ancX = movP1 ? o.x2 : o.x1, ancY = movP1 ? o.y2 : o.y1; let ex = p.x, ey = p.y;
      if (e.shiftKey) { const ddx = ex - ancX, ddy = ey - ancY; if (Math.abs(ddx) > Math.abs(ddy) * 2.2) ey = ancY; else if (Math.abs(ddy) > Math.abs(ddx) * 2.2) ex = ancX; else { const m = (Math.abs(ddx) + Math.abs(ddy)) / 2; ex = ancX + Math.sign(ddx || 1) * m; ey = ancY + Math.sign(ddy || 1) * m; } }
      if (movP1) { o.x1 = ex; o.y1 = ey; } else { o.x2 = ex; o.y2 = ey; }
      renderOverlay(); return;
    }
    const dx = p.x - drag.sx, dy = p.y - drag.sy;
    if (drag.mode === 'move-line') { o.x1 = drag.orig.x1 + dx; o.y1 = drag.orig.y1 + dy; o.x2 = drag.orig.x2 + dx; o.y2 = drag.orig.y2 + dy; }
    else if (drag.mode === 'move') { o.x = drag.orig.x + dx; o.y = drag.orig.y + dy; if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) drag.moved = true; }
    else if (drag.mode === 'create') { o.x = Math.min(drag.sx, p.x); o.y = Math.min(drag.sy, p.y); o.w = Math.abs(p.x - drag.sx); o.h = Math.abs(p.y - drag.sy); }
    else if (drag.mode === 'resize') { let { x, y, w, h } = drag.orig, hd = drag.h; if (hd.includes('e')) w = Math.max(MIN, drag.orig.w + dx); if (hd.includes('s')) h = Math.max(MIN, drag.orig.h + dy); if (hd.includes('w')) { w = Math.max(MIN, drag.orig.w - dx); x = drag.orig.x + drag.orig.w - w; } if (hd.includes('n')) { h = Math.max(MIN, drag.orig.h - dy); y = drag.orig.y + drag.orig.h - h; } Object.assign(o, { x, y, w, h }); }
    renderOverlay();
  }
  function drawPreview(pts) {
    let g = layer.querySelector('.ed-drawprev'); if (!g) { g = elx('div', 'ed-drawprev'); g.style.cssText = 'position:absolute;inset:0;pointer-events:none'; layer.appendChild(g); }
    const sc = state.scale; g.innerHTML = `<svg width="100%" height="100%" style="overflow:visible"><polyline points="${pts.map((p) => `${p[0] * sc},${p[1] * sc}`).join(' ')}" fill="none" stroke="${state.style.color}" stroke-width="${Math.max(1, state.style.size * sc)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function onUp() {
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
    if (layer && drag && drag.pid != null) { try { layer.releasePointerCapture(drag.pid); } catch {} }
    if (drag && drag.mode === 'move' && drag.editId && !drag.moved) { state.editing = drag.editId; drag = null; renderOverlay(); focusEditing(); updateProps(); return; }
    if (drag && drag.mode === 'create') { const o = find(drag.id); if (o && (o.w < MIN || o.h < MIN)) { const a = objs(); a.splice(a.indexOf(o), 1); state.sel = null; undo.pop(); refreshBtns(); } else setTool('select'); renderOverlay(); }
    else if (drag && drag.mode === 'draw') {
      const pts = drag.pts; const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x || 1, h = Math.max(...ys) - y || 1;
      if (pts.length > 1 && (w > 2 || h > 2)) { const o = { id: drag.id, type: 'draw', x, y, w, h, color: state.style.color, size: state.style.thickness, points: pts.map((p) => [(p[0] - x) / w, (p[1] - y) / h]) }; objs().push(o); state.sel = o.id; setTool('select'); }
      else undo.pop();
      const pv = layer.querySelector('.ed-drawprev'); if (pv) pv.remove(); renderOverlay();
    }
    else if (drag && drag.mode === 'line-create') { const o = find(drag.id); if (o && Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < MIN) { const a = objs(); a.splice(a.indexOf(o), 1); state.sel = null; undo.pop(); refreshBtns(); } else setTool('select'); renderOverlay(); }
    drag = null;
  }

  // ── Vignettes ──
  async function buildThumbs() {
    for (let n = 1; n <= pdf.numPages; n++) { const it = elx('button', 'ed-thumb'); it.dataset.n = String(n); it.innerHTML = `<span class="ed-thumb-cv"></span><span class="ed-thumb-n">${n}</span>`; it.onclick = () => goTo(n); thumbsEl.appendChild(it); }
    for (let n = 1; n <= pdf.numPages; n++) { const page = await pdf.getPage(n); const vp = page.getViewport({ scale: 1 }); const tw = 132, v = page.getViewport({ scale: (tw / vp.width) * DPR }); const c = elx('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height); c.style.width = tw + 'px'; c.style.height = Math.floor(v.height / DPR) + 'px'; await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const slot = thumbsEl.querySelector(`.ed-thumb[data-n="${n}"] .ed-thumb-cv`); if (slot) slot.appendChild(c); }
  }
  function highlightThumb() { thumbsEl.querySelectorAll('.ed-thumb').forEach((t) => t.classList.toggle('is-active', t.dataset.n === String(state.page))); const a = thumbsEl.querySelector('.ed-thumb.is-active'); if (a) a.scrollIntoView({ block: 'nearest' }); }

  // ── Nav / zoom / outils / propriétés ──
  async function goTo(n) { n = Math.max(1, Math.min(pdf.numPages, n | 0)); if (n === state.page && layer) return; commitEdit(); state.page = n; state.sel = null; await renderPage(); }
  async function setScale(s, keepFit = false) { commitEdit(); state.scale = Math.max(0.2, Math.min(5, s)); if (!keepFit) state.fit = false; await renderPage(); }
  async function fitWidth() { const page = await pdf.getPage(state.page); const vp = page.getViewport({ scale: 1 }); const st = $('.ed-stage'); state.fit = true; await setScale(Math.max(0.2, Math.min(2.2, Math.min((st.clientWidth - 56) / vp.width, (st.clientHeight - 48) / vp.height))), true); }
  function setTool(t) { if (t !== 'text') commitEdit(); state.tool = t; root.querySelectorAll('.ed-tool').forEach((b) => b.classList.toggle('is-active', b.dataset.tool === t)); updateProps(); if (t === 'crop' && !state.cropBox) { state.cropBox = { x: 0, y: 0, w: pageW, h: pageH }; toast(T.cropHint); } if (layer) renderOverlay(); if (t === 'image') imgFile.click(); }
  function applyStyle() { const o = state.sel && find(state.sel); if (!o) return; if (o.type !== 'highlight') o.color = state.style.color; if (o.type === 'text') o.size = state.style.size; else if (o.type === 'rect' || o.type === 'ellipse' || o.type === 'line' || o.type === 'draw') o.size = state.style.thickness; renderOverlay(); }

  // ── Évènements ──
  $('.ed-close').onclick = destroy;
  $('.ed-bar-c').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b) return; ({ prev: () => goTo(state.page - 1), next: () => goTo(state.page + 1), zin: () => setScale(state.scale * 1.2), zout: () => setScale(state.scale / 1.2), fit: fitWidth }[b.dataset.act] || (() => {}))(); });
  $('.ed-tools').addEventListener('click', (e) => { const tl = e.target.closest('.ed-tool'); const ac = e.target.closest('[data-act]'); if (tl) setTool(tl.dataset.tool); else if (ac) ({ undo: doUndo, redo: doRedo, del: deleteSel, sign: openSignModal }[ac.dataset.act] || (() => {}))(); });
  colorIn.addEventListener('change', () => { state.style.color = colorIn.value; if (state.sel) { snapshot(); applyStyle(); } });
  sizeIn.addEventListener('change', () => { state.style.size = Math.max(1, parseInt(sizeIn.value, 10) || 16); if (state.sel) { snapshot(); applyStyle(); } });
  thickIn.addEventListener('change', () => { state.style.thickness = clamp(parseInt(thickIn.value, 10) || 3, 1, 60); if (state.sel) { snapshot(); applyStyle(); } });
  imgFile.addEventListener('change', () => { const f = imgFile.files[0]; imgFile.value = ''; if (!f) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => placeImage(rd.result, im.width, im.height, 0.5); im.src = rd.result; }; rd.readAsDataURL(f); });
  pageNumInput.addEventListener('change', () => goTo(parseInt(pageNumInput.value, 10) || 1));
  function onKey(e) { if (signOpen) return; const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) { if (e.key === 'Escape') { commitEdit(); renderOverlay(); } return; } if (e.key === 'Escape') { state.sel ? select(null) : destroy(); } else if (e.key === 'Delete' || e.key === 'Backspace') { if (state.sel) { e.preventDefault(); deleteSel(); } } else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); doRedo(); } else if (e.key === 'ArrowRight') goTo(state.page + 1); else if (e.key === 'ArrowLeft') goTo(state.page - 1); }
  let rT; function onResize() { clearTimeout(rT); rT = setTimeout(() => { if (state.fit) fitWidth(); }, 150); }
  window.addEventListener('keydown', onKey); window.addEventListener('resize', onResize); updateProps();
  $('.ed-stage').addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setScale(state.scale * (e.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });
  stageInner.addEventListener('pointerdown', (e) => { if (e.target.closest('.ed-layer')) onDown(e); });
  stageInner.addEventListener('dblclick', (e) => { const el = e.target.closest('.ed-obj-text'); if (el) { state.sel = el.dataset.id; state.editing = el.dataset.id; renderOverlay(); focusEditing(); updateProps(); } });
  // ── Image / Signature (A2) ──
  function toast(msg) { const t = elx('div', 'ed-toast', msg); root.appendChild(t); setTimeout(() => t.classList.add('ed-toast-out'), 4200); setTimeout(() => t.remove(), 5000); }
  function placeImage(src, natW, natH, frac = 0.5) {
    snapshot();
    const r = (natW || 1) / (natH || 1), maxW = pageW * frac;
    let w = Math.min(maxW, natW || maxW), h = w / r;
    if (h > pageH * 0.6) { h = pageH * 0.6; w = h * r; }
    const o = { id: 'o' + (++UID), type: 'image', x: (pageW - w) / 2, y: (pageH - h) / 2, w, h, src };
    objs().push(o); state.sel = o.id; renderOverlay();
  }

  async function openSignModal() {
    if (signOpen) return; signOpen = true; commitEdit();
    const FONTS = ['Sign Caveat', 'Sign Dancing', 'Sign Vibes'];
    const INKS = ['#1b2a4a', '#0b3d91', '#111111'];
    const m = elx('div', 'ed-sign');
    m.innerHTML = `
      <div class="ed-sign-card" role="dialog" aria-label="${T.sgTitle}">
        <div class="ed-sign-head"><strong>${T.sgTitle}</strong><button class="ed-sign-x" type="button" title="${T.sgCancel}">${IC.close}</button></div>
        <div class="ed-sign-tabs">
          <button class="ed-sign-tab is-active" type="button" data-tab="draw">${T.sgDraw}</button>
          <button class="ed-sign-tab" type="button" data-tab="type">${T.sgType}</button>
          <button class="ed-sign-tab" type="button" data-tab="import">${T.sgImport}</button>
        </div>
        <div class="ed-sign-body">
          <div class="ed-sign-pane" data-pane="draw"><canvas class="ed-sign-pad"></canvas></div>
          <div class="ed-sign-pane" data-pane="type" hidden>
            <input class="ed-sign-name" type="text" autocomplete="off" placeholder="${T.sgPh}" maxlength="40"/>
            <div class="ed-sign-fonts"></div>
            <div class="ed-sign-preview"><canvas class="ed-sign-tcv"></canvas></div>
          </div>
          <div class="ed-sign-pane" data-pane="import" hidden>
            <label class="ed-sign-drop">${IC.image}<span>${T.sgImport}</span><input class="ed-sign-file" type="file" accept="image/*" hidden/></label>
            <div class="ed-sign-preview"><img class="ed-sign-iv" alt=""/></div>
          </div>
        </div>
        <div class="ed-sign-foot">
          <span class="ed-sign-inks"></span>
          <button class="ed-sign-clear ed-btn" type="button">${T.sgClear}</button>
          <span class="ed-sign-hint">${IC.lock}<span>${T.sgHint}</span></span>
          <span class="ed-sign-spacer"></span>
          <button class="ed-sign-cancel ed-btn" type="button">${T.sgCancel}</button>
          <button class="ed-sign-place ed-btn ed-save" type="button" disabled>${T.sgPlace}</button>
        </div>
      </div>`;
    root.appendChild(m);
    const card = m.querySelector('.ed-sign-card');
    // L'onglet « dactylographier » (.ed-sign-name) est masqué par défaut → on cible le 1er contrôle visible (la croix de fermeture).
    const releaseSign = trapFocus(card, { initialFocus: card.querySelector('.ed-sign-x') });
    const q = (s) => m.querySelector(s);
    let ink = INKS[0], font = FONTS[0], tab = 'draw', imported = null;
    const placeBtn = q('.ed-sign-place'), inksEl = q('.ed-sign-inks'), fontsEl = q('.ed-sign-fonts');

    INKS.forEach((c, i) => { const b = elx('button', 'ed-sign-ink' + (i ? '' : ' is-active')); b.type = 'button'; b.style.background = c; b.onclick = () => { ink = c; inksEl.querySelectorAll('.ed-sign-ink').forEach((x) => x.classList.remove('is-active')); b.classList.add('is-active'); if (tab === 'type') renderType(); }; inksEl.appendChild(b); });
    FONTS.forEach((fam, i) => { const b = elx('button', 'ed-sign-font' + (i ? '' : ' is-active')); b.type = 'button'; b.style.fontFamily = `'${fam}'`; b.textContent = 'Abc'; b.onclick = () => { font = fam; fontsEl.querySelectorAll('.ed-sign-font').forEach((x) => x.classList.remove('is-active')); b.classList.add('is-active'); renderType(); }; fontsEl.appendChild(b); });
    Promise.all(FONTS.map((f) => (document.fonts ? document.fonts.load(`48px '${f}'`) : Promise.resolve()).catch(() => {}))).then(() => { if (tab === 'type') renderType(); });

    const pad = q('.ed-sign-pad'); let pctx, drawing = false, hasInk = false, last = null;
    function sizePad() { const r = pad.getBoundingClientRect(); pad.width = Math.max(1, Math.floor(r.width * DPR)); pad.height = Math.max(1, Math.floor(r.height * DPR)); pctx = pad.getContext('2d'); pctx.scale(DPR, DPR); pctx.lineJoin = pctx.lineCap = 'round'; }
    const padPt = (e) => { const r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    pad.addEventListener('pointerdown', (e) => { drawing = true; last = padPt(e); try { pad.setPointerCapture(e.pointerId); } catch {} });
    pad.addEventListener('pointermove', (e) => { if (!drawing || !pctx) return; const p = padPt(e); pctx.strokeStyle = ink; pctx.lineWidth = 2.6; pctx.beginPath(); pctx.moveTo(last.x, last.y); pctx.lineTo(p.x, p.y); pctx.stroke(); last = p; hasInk = true; updatePlace(); });
    const endStroke = () => { drawing = false; }; pad.addEventListener('pointerup', endStroke); pad.addEventListener('pointercancel', endStroke);

    const nameIn = q('.ed-sign-name'), tcv = q('.ed-sign-tcv');
    function renderType() { const txt = (nameIn.value || '').trim(), sz = 72, cx = tcv.getContext('2d'); cx.setTransform(1, 0, 0, 1, 0, 0); cx.font = `${sz}px '${font}'`; const w = Math.max(2, Math.ceil(cx.measureText(txt || ' ').width)) + 28, h = Math.ceil(sz * 1.7); tcv.width = Math.floor(w * DPR); tcv.height = Math.floor(h * DPR); tcv.style.width = w + 'px'; tcv.style.height = h + 'px'; cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, w, h); cx.fillStyle = ink; cx.textBaseline = 'alphabetic'; cx.font = `${sz}px '${font}'`; cx.fillText(txt, 14, sz * 1.15); updatePlace(); }
    nameIn.addEventListener('input', renderType);

    const fileIn = q('.ed-sign-file'), iv = q('.ed-sign-iv');
    fileIn.addEventListener('change', () => { const f = fileIn.files[0]; fileIn.value = ''; if (!f) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { imported = { src: rd.result, w: im.naturalWidth, h: im.naturalHeight }; iv.src = rd.result; updatePlace(); }; im.src = rd.result; }; rd.readAsDataURL(f); });

    function hasContent() { return tab === 'draw' ? hasInk : tab === 'type' ? !!nameIn.value.trim() : !!imported; }
    function updatePlace() { placeBtn.disabled = !hasContent(); }
    function setTab(t) { tab = t; m.querySelectorAll('.ed-sign-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === t)); m.querySelectorAll('.ed-sign-pane').forEach((p) => { p.hidden = p.dataset.pane !== t; }); q('.ed-sign-clear').style.display = t === 'draw' ? '' : 'none'; inksEl.style.display = t === 'import' ? 'none' : ''; if (t === 'draw') requestAnimationFrame(sizePad); if (t === 'type') renderType(); updatePlace(); }
    m.querySelectorAll('.ed-sign-tab').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); });
    q('.ed-sign-clear').onclick = () => { if (tab === 'draw' && pctx) { pctx.clearRect(0, 0, pad.width, pad.height); hasInk = false; updatePlace(); } };

    function close() { signOpen = false; window.removeEventListener('keydown', onSignKey, true); releaseSign(); m.remove(); }
    function onSignKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    window.addEventListener('keydown', onSignKey, true);
    q('.ed-sign-x').onclick = close; q('.ed-sign-cancel').onclick = close;
    m.addEventListener('pointerdown', (e) => { if (e.target === m) close(); });
    placeBtn.onclick = async () => { let out = null; if (tab === 'draw') out = trimCanvas(pad); else if (tab === 'type') { try { await document.fonts.load(`72px '${font}'`); } catch {} renderType(); out = trimCanvas(tcv); } else if (imported) out = imported; if (!out) return; close(); placeImage(out.src, out.w, out.h, 0.36); };

    requestAnimationFrame(sizePad);
  }

  // ── Export (L4) — pdf-lib, 100 % navigateur ──
  const hexRgb = (h) => { const n = parseInt((h || '#000000').slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  const dataBytes = (durl) => { const b = atob(durl.split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function toPng(durl) { const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = durl; }); const c = elx('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return dataBytes(c.toDataURL('image/png')); }
  // Rastérise un BLOC de texte multi-ligne (tout script : arabe shaping+bidi, CJK, emoji…) via le
  // canvas du navigateur, puis l'embarque en image — pdf-lib/StandardFonts est Latin-1 only et lèverait.
  // Retour à la ligne dans la largeur du cadre (découpe par caractère → gère le CJK sans espaces).
  function rasterTextBlock(text, { wPt, sz, color }) {
    const SS = 3, CMAX = 8192; // marge sous la limite du canvas navigateur (~16384px)
    const fpx = Math.max(6, sz * SS);
    const family = "'Archivo', Arial, 'Segoe UI', 'Noto Sans', sans-serif";
    const dir = /[֐-ۿݐ-ݿࢠ-ࣿﭐ-﻿]/.test(String(text || '')) ? 'rtl' : 'ltr'; // hébreu+arabe (PAS le CJK) → ordre correct
    const cw = Math.max(8, Math.round(wPt * SS));
    const padX = Math.ceil(fpx * 0.1), padTop = Math.ceil(fpx * 0.08), lh = fpx * 1.25;
    const ctxM = elx('canvas').getContext('2d'); ctxM.font = `600 ${fpx}px ${family}`; ctxM.direction = dir;
    const innerW = Math.max(1, cw - padX * 2);
    const lines = [];
    for (const para of String(text || '').split('\n')) {
      if (!para) { lines.push(''); continue; }
      let line = '';
      for (const ch of para) {
        if (line && ctxM.measureText(line + ch).width > innerW) {
          const sp = line.lastIndexOf(' ');
          if (sp > 0) { lines.push(line.slice(0, sp)); line = line.slice(sp + 1) + ch; }
          else { lines.push(line); line = ch; }
        } else line += ch;
      }
      lines.push(line);
    }
    const chFull = Math.ceil(padTop + lh * lines.length + fpx * 0.35);
    const k = Math.min(1, CMAX / Math.max(cw, chFull)); // baisse la résolution si trop grand (taille logique inchangée)
    const cv = elx('canvas'); cv.width = Math.max(1, Math.round(cw * k)); cv.height = Math.max(1, Math.round(chFull * k));
    const ctx = cv.getContext('2d'); if (k !== 1) ctx.scale(k, k);
    ctx.font = `600 ${fpx}px ${family}`; ctx.direction = dir;
    ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    for (let i = 0; i < lines.length; i += 1) ctx.fillText(lines[i], padX, padTop + lh * i + fpx * 0.82);
    const b64 = cv.toDataURL('image/png').split(',')[1];
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
    return { bytes: u, wPt: cw / SS, hPt: chFull / SS };
  }
  let exporting = false;
  async function doExport() {
    if (exporting) return; commitEdit(); exporting = true; const btn = $('.ed-save'); btn.disabled = true;
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('/vendor/pdf-lib/pdf-lib.esm.min.js');
      const doc = await PDFDocument.load(state.srcBytes); const font = await doc.embedFont(StandardFonts.Helvetica);
      try { await document.fonts.ready; } catch { /* polices déjà prêtes */ }
      const cache = new Map();
      // ── Caviardage (A2.2) : rastérise chaque page contenant des boîtes 'redact' et REMPLACE la page d'origine par
      //     cette image aplatie (boîtes noires peintes dessus) → le contenu sous/autour du masque est réellement
      //     supprimé du fichier (texte non récupérable). Tout échec lève une exception → export annulé. ──
      const redactNums = Object.keys(model).filter((k) => (model[k] || []).some((o) => o.type === 'redact')).map((k) => parseInt(k, 10)).sort((a, b) => a - b);
      for (const n of redactNums) {
        const boxes = (model[n] || []).filter((o) => o.type === 'redact'); if (!boxes.length) continue;
        const rp = await pdf.getPage(n); const rbase = rp.getViewport({ scale: 1 });
        const rsc = Math.max(1.5, Math.min(2.2, 3000 / Math.max(rbase.width, rbase.height)));
        const rvp = rp.getViewport({ scale: rsc }); const rcv = elx('canvas'); rcv.width = Math.floor(rvp.width); rcv.height = Math.floor(rvp.height);
        const rcx = rcv.getContext('2d'); if (!rcx) throw new Error('redact: pas de contexte 2D');
        await rp.render({ canvasContext: rcx, viewport: rvp }).promise;
        rcx.fillStyle = '#000'; for (const b of boxes) rcx.fillRect(Math.floor(b.x * rsc), Math.floor(b.y * rsc), Math.ceil(b.w * rsc), Math.ceil(b.h * rsc));
        const rimg = await doc.embedJpg(dataBytes(rcv.toDataURL('image/jpeg', 0.92)));
        const tgt = doc.getPage(n - 1); const rw = tgt.getWidth(), rh = tgt.getHeight();
        doc.removePage(n - 1); const np = doc.insertPage(n - 1, [rw, rh]); np.drawImage(rimg, { x: 0, y: 0, width: rw, height: rh });
      }
      const pages = doc.getPages();
      const wrapText = (t, f, s, mw) => { if (!t) return ['']; const out = []; let cur = ''; for (const w of t.split(' ')) { const tt = cur ? cur + ' ' + w : w; if (!cur || f.widthOfTextAtSize(tt, s) <= mw) cur = tt; else { out.push(cur); cur = w; } } out.push(cur); return out; };
      for (const k of Object.keys(model)) {
        const page = pages[parseInt(k, 10) - 1]; const list = model[k]; if (!page || !list || !list.length) continue; const ph = page.getHeight();
        for (const o of list) {
          if (o.type === 'redact') continue; // déjà aplati dans la passe de caviardage ci-dessus
          const c = rgb(...hexRgb(o.color)); const bw = Math.max(0.5, o.size || 2);
          if (o.type === 'rect') page.drawRectangle({ x: o.x, y: ph - o.y - o.h, width: o.w, height: o.h, borderColor: c, borderWidth: bw });
          else if (o.type === 'ellipse') page.drawEllipse({ x: o.x + o.w / 2, y: ph - o.y - o.h / 2, xScale: o.w / 2, yScale: o.h / 2, borderColor: c, borderWidth: bw });
          else if (o.type === 'highlight') page.drawRectangle({ x: o.x, y: ph - o.y - o.h, width: o.w, height: o.h, color: rgb(...hexRgb(o.color || HL)), opacity: 0.4 });
          else if (o.type === 'line') page.drawLine({ start: { x: o.x1, y: ph - o.y1 }, end: { x: o.x2, y: ph - o.y2 }, thickness: bw, color: c });
          else if (o.type === 'draw') { const P = o.points.map((p) => ({ x: o.x + p[0] * o.w, y: ph - (o.y + p[1] * o.h) })); for (let i = 1; i < P.length; i++) page.drawLine({ start: P[i - 1], end: P[i], thickness: bw, color: c }); }
          else if (o.type === 'text') {
            const sz = o.size || 16, maxW = Math.max(8, o.w - 4);
            const probe = (o.text || '').replace(/\n/g, ' ') || ' ';
            let encodable = true; try { font.widthOfTextAtSize(probe, sz); } catch { encodable = false; }
            if (encodable) {
              let li = 0;
              for (const para of (o.text || '').split('\n')) { for (const ln of wrapText(para, font, sz, maxW)) { if (ln) page.drawText(ln, { x: o.x + 2, y: ph - o.y - sz * (0.82 + li * 1.25), size: sz, font, color: c }); li++; } }
            } else {
              // texte non-latin → image rastérisée par le canvas (shaping/bidi/CJK corrects)
              const r = rasterTextBlock(o.text || '', { wPt: Math.max(8, o.w), sz, color: o.color });
              const png = await doc.embedPng(r.bytes);
              page.drawImage(png, { x: o.x, y: ph - o.y - r.hPt, width: r.wPt, height: r.hPt });
            }
          }
          else if (o.type === 'image') { let e = cache.get(o.src); if (!e) { try { e = /^data:image\/jpe?g/i.test(o.src) ? await doc.embedJpg(dataBytes(o.src)) : /^data:image\/png/i.test(o.src) ? await doc.embedPng(dataBytes(o.src)) : await doc.embedPng(await toPng(o.src)); } catch { e = await doc.embedPng(await toPng(o.src)); } cache.set(o.src, e); } page.drawImage(e, { x: o.x, y: ph - o.y - o.h, width: o.w, height: o.h }); }
        }
      }
      // ── Recadrage (A2.3) : CropBox ET MediaBox sur toutes les pages selon la zone définie.
      // La CropBox seule ne suffit pas : c'est la fenêtre d'AFFICHAGE — beaucoup de pilotes
      // d'impression utilisent la MediaBox (taille physique) et imprimaient la page entière
      // avec le contenu rogné minuscule au milieu. On règle donc les deux au même rectangle. ──
      if (state.cropBox) {
        const cb = state.cropBox;
        for (const page of pages) {
          const pw = page.getWidth(), ph2 = page.getHeight();
          const x = Math.max(0, cb.x), top = Math.max(0, cb.y);
          const w = Math.min(pw, cb.x + cb.w) - x, h = Math.min(ph2, cb.y + cb.h) - top;
          if (w > 4 && h > 4 && (x > 0.5 || top > 0.5 || w < pw - 0.5 || h < ph2 - 0.5)) {
            // state.cropBox vient de l'espace rendu PDF.js (rotation déjà appliquée). Régler
            // la MediaBox avec ces coordonnées n'est correct QUE sur une page non pivotée :
            // sinon le rognage sortirait de travers. Pour les pages pivotées on conserve la
            // CropBox seule (comportement d'avant, non destructif).
            const rot = page.getRotation().angle;
            page.setCropBox(x, ph2 - top - h, w, h);
            if (rot === 0) page.setMediaBox(x, ph2 - top - h, w, h);
          }
        }
      }
      const out = await doc.save(); const blob = new Blob([out], { type: 'application/pdf' }); const url = URL.createObjectURL(blob);
      const a = elx('a'); a.href = url; a.download = fileName + '-' + (opts.suffix || 'modifie') + '.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { console.error('export', e); alert(T.error); }
    finally { exporting = false; btn.disabled = false; }
  }
  $('.ed-save').onclick = doExport;

  await buildThumbs(); await fitWidth(); loadingEl.remove();
  releaseTrap = trapFocus(root, { initialFocus: root.querySelector('.ed-close') });
  if (opts.tool) setTool(opts.tool);
  if (opts.tool === 'redact') toast(T.redactHint);
  if (opts.openSign) openSignModal();
  return { destroy };
}
