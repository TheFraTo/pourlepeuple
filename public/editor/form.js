/**
 * Remplisseur visuel de formulaire PDF (Z7) — 100 % navigateur (rien n'est envoyé).
 * Éditeur dédié de l'outil `pdf-fill-form`. Détecte les champs AcroForm via PDF.js
 * `page.getAnnotations()` (widgets : rect, fieldType Tx/Btn/Ch, fieldName, options,
 * valeur courante) et superpose un VRAI contrôle HTML par champ, positionné exactement
 * sur le rect (mis à l'échelle avec la page). Les valeurs sont conservées dans un modèle
 * indexé par fieldName. Export via pdf-lib (`doc.getForm()` → setText/check/select…),
 * avec bascule « Aplatir » (form.flatten()). Réutilise le rendu PDF.js + le chrome
 * `.ed-root`/`.ed-bar`/`.ed-stage`/`.ed-page`/`.ed-layer` de editor.js.
 */
import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
import { rasterText } from '/editor/overlay.js';
import { bindVisualViewport, keepFocusVisible } from '/editor/viewport.js';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';

const DPR = Math.min(window.devicePixelRatio || 1, 2);

const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20), minus: svg('<path d="M5 12h14"/>', 20), plus: svg('<path d="M12 5v14M5 12h14"/>', 20),
  fit: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 20), prev: svg('<path d="M15 18l-6-6 6-6"/>', 20), next: svg('<path d="M9 6l6 6-6 6"/>', 20),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
};

// ── i18n autonome (fr par défaut + en/es/ar/zh/tr) — chrome + message « aucun champ » + label « Aplatir » ──
const STR_FR = {
  title: 'Remplir un formulaire', subtitle: 'Formulaire PDF', close: 'Fermer', save: 'Enregistrer', download: 'Télécharger',
  fit: 'Ajuster', zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière', prev: 'Page précédente', next: 'Page suivante',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement du PDF…', error: 'Impossible d’ouvrir ce PDF.',
  noFields: 'Ce PDF ne contient pas de champs de formulaire.',
  flatten: 'Aplatir (verrouiller)', flattenHint: 'Les champs deviennent non modifiables après enregistrement.',
  fieldsFound: (n) => `${n} champ(s) détecté(s) — cliquez pour saisir, cochez ou choisissez.`,
  rasterized: (n) => `${n} champ(s) en écriture non latine intégré(s) en image (non modifiables ensuite).`,
};
const FORM_I18N = {
  en: {
    title: 'Fill a form', subtitle: 'PDF form', close: 'Close', save: 'Save', download: 'Download',
    fit: 'Fit', zoomIn: 'Zoom in', zoomOut: 'Zoom out', prev: 'Previous page', next: 'Next page',
    privacy: '100% in your browser — nothing is uploaded', loading: 'Loading PDF…', error: 'Could not open this PDF.',
    noFields: 'This PDF does not contain any form fields.',
    flatten: 'Flatten (lock)', flattenHint: 'Fields become non-editable after saving.',
    fieldsFound: (n) => `${n} field(s) detected — click to type, tick or choose.`,
    rasterized: (n) => `${n} field(s) with non-Latin text embedded as image (no longer editable).`,
  },
  es: {
    title: 'Rellenar un formulario', subtitle: 'Formulario PDF', close: 'Cerrar', save: 'Guardar', download: 'Descargar',
    fit: 'Ajustar', zoomIn: 'Acercar', zoomOut: 'Alejar', prev: 'Página anterior', next: 'Página siguiente',
    privacy: '100 % en tu navegador — no se envía nada', loading: 'Cargando el PDF…', error: 'No se pudo abrir este PDF.',
    noFields: 'Este PDF no contiene campos de formulario.',
    flatten: 'Aplanar (bloquear)', flattenHint: 'Los campos quedan no editables tras guardar.',
    fieldsFound: (n) => `${n} campo(s) detectado(s) — haz clic para escribir, marca o elige.`,
    rasterized: (n) => `${n} campo(s) con texto no latino integrado(s) como imagen (ya no editables).`,
  },
  ar: {
    title: 'تعبئة نموذج', subtitle: 'نموذج PDF', close: 'إغلاق', save: 'حفظ', download: 'تنزيل',
    fit: 'ملاءمة', zoomIn: 'تكبير', zoomOut: 'تصغير', prev: 'الصفحة السابقة', next: 'الصفحة التالية',
    privacy: '100% في متصفحك — لا يتم إرسال أي شيء', loading: 'جارٍ تحميل ملف PDF…', error: 'تعذّر فتح ملف PDF هذا.',
    noFields: 'لا يحتوي ملف PDF هذا على حقول نموذج.',
    flatten: 'تسطيح (قفل)', flattenHint: 'تصبح الحقول غير قابلة للتعديل بعد الحفظ.',
    fieldsFound: (n) => `تم اكتشاف ${n} حقل (حقول) — انقر للكتابة أو التحديد أو الاختيار.`,
    rasterized: (n) => `تم تضمين ${n} حقل (حقول) بنص غير لاتيني كصورة (غير قابلة للتعديل بعد ذلك).`,
  },
  zh: {
    title: '填写表单', subtitle: 'PDF 表单', close: '关闭', save: '保存', download: '下载',
    fit: '适应', zoomIn: '放大', zoomOut: '缩小', prev: '上一页', next: '下一页',
    privacy: '100% 在您的浏览器中完成 — 不上传任何内容', loading: '正在加载 PDF…', error: '无法打开此 PDF。',
    noFields: '此 PDF 不包含任何表单字段。',
    flatten: '展平（锁定）', flattenHint: '保存后字段将不可编辑。',
    fieldsFound: (n) => `检测到 ${n} 个字段 — 点击输入、勾选或选择。`,
    rasterized: (n) => `${n} 个含非拉丁文字的字段已嵌入为图片（之后不可编辑）。`,
  },
  tr: {
    title: 'Form doldur', subtitle: 'PDF formu', close: 'Kapat', save: 'Kaydet', download: 'İndir',
    fit: 'Sığdır', zoomIn: 'Yakınlaştır', zoomOut: 'Uzaklaştır', prev: 'Önceki sayfa', next: 'Sonraki sayfa',
    privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', loading: 'PDF yükleniyor…', error: 'Bu PDF açılamadı.',
    noFields: 'Bu PDF herhangi bir form alanı içermiyor.',
    flatten: 'Düzleştir (kilitle)', flattenHint: 'Alanlar kaydettikten sonra düzenlenemez hâle gelir.',
    fieldsFound: (n) => `${n} alan algılandı — yazmak, işaretlemek veya seçmek için tıklayın.`,
    rasterized: (n) => `Latin olmayan metin içeren ${n} alan görüntü olarak gömüldü (artık düzenlenemez).`,
  },
};

// Construit une clé de modèle stable pour les boutons sans nom propre.
const fieldKey = (a) => a.fieldName || a.id;

const RTL_RE = /[֐-ۿݐ-ݿࢠ-ࣿﭐ-﻿]/; // hébreu + arabe → direction de base RTL (même regex qu'overlay.js)

// Rastérise un BLOC multi-lignes (champ multiLine) en PNG via le canvas — wrap aux mots dans wPt,
// découpe par caractère (gère le CJK sans espaces), shaping arabe + bidi assurés par le navigateur.
// Même approche que rasterText (overlay.js) en version multi-lignes, dimensions en POINTS PDF.
function rasterLines(text, { wPt, sz, color }) {
  const SS = 3, CMAX = 8192; // suréchantillonnage ×3 ; marge sous la limite du canvas navigateur (~16384px)
  const fpx = Math.max(6, sz * SS);
  const family = "'Archivo', Arial, 'Segoe UI', 'Noto Sans', sans-serif";
  const dir = RTL_RE.test(String(text || '')) ? 'rtl' : 'ltr';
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

export async function mountForm(file, opts = {}) {
  const T = Object.assign({}, STR_FR, FORM_I18N[opts.locale] || {});
  const fileName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const root = elx('div', 'ed-root fm-root'); if (opts.rtl) root.dir = 'rtl';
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
        <label class="fm-flatten" title="${T.flattenHint}"><input type="checkbox" class="fm-flatten-cb"/> <span>${T.flatten}</span></label>
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save fm-save" title="${T.save}">${IC.save}<span>${T.save}</span></button>
      </div>
    </header>
    <div class="ed-body"><aside class="ed-thumbs"></aside><main class="ed-stage"><div class="ed-stage-inner"></div></main></div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  // Mobile : suit le clavier virtuel et garde le champ focalisé au-dessus de lui.
  const unbindVV = bindVisualViewport(root);
  const unbindFocus = keepFocusVisible(root, '.fm-in, .fm-cb, .fm-radio');

  const $ = (s) => root.querySelector(s);
  const thumbsEl = $('.ed-thumbs'), stageInner = $('.ed-stage-inner'), zoomEl = $('.ed-zoom');
  const pageNumInput = $('.ed-pagenum'), pageCountEl = $('.ed-pagecount'), loadingEl = $('.ed-loading');
  const flattenCb = $('.fm-flatten-cb');

  const state = { pdf: null, page: 1, scale: 1, fit: true, rendering: false, srcBytes: null };
  // Modèle des valeurs saisies, indexé par fieldName (text/choice → string ; checkbox → bool ; radio → exportValue choisi).
  const model = {};
  // Métadonnées des champs par page (annotations widget pertinentes), pour le rendu de la couche.
  const fieldsByPage = {};
  let totalFields = 0;

  function destroy() { try { state.pdf && state.pdf.destroy(); } catch {} unbindFocus(); unbindVV(); document.body.style.overflow = prevOv; root.remove(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); }

  let pdf;
  try { const buf = await file.arrayBuffer(); state.srcBytes = new Uint8Array(buf); pdf = await pdfjsLib.getDocument({ data: state.srcBytes.slice() }).promise; state.pdf = pdf; }
  catch (e) { loadingEl.innerHTML = `<p class="ed-err">${T.error}</p><button class="ed-btn ed-close2">${T.close}</button>`; loadingEl.querySelector('.ed-close2').onclick = destroy; return { destroy }; }
  pageCountEl.textContent = String(pdf.numPages);

  // ── Détection des champs : récupère les annotations widget de chaque page et construit le modèle initial ──
  function isWidget(a) { return a.subtype === 'Widget' && a.fieldType && a.rect; }
  function collectField(a) {
    const ft = a.fieldType;
    const name = a.fieldName;
    if (ft === 'Tx') {
      if (name && !(name in model)) model[name] = typeof a.fieldValue === 'string' ? a.fieldValue : (a.fieldValue == null ? '' : String(a.fieldValue));
      return { kind: a.multiLine ? 'textarea' : 'text', a, name };
    }
    if (ft === 'Btn') {
      if (a.checkBox) {
        const onVal = a.exportValue || 'Yes';
        if (name && !(name in model)) model[name] = a.fieldValue != null && a.fieldValue !== 'Off' && a.fieldValue === onVal;
        return { kind: 'checkbox', a, name, onVal };
      }
      if (a.radioButton) {
        // La valeur courante du groupe vit dans fieldValue (partagée par tous les widgets du groupe).
        if (name && !(name in model)) model[name] = (a.fieldValue != null && a.fieldValue !== 'Off') ? a.fieldValue : null;
        return { kind: 'radio', a, name, onVal: a.buttonValue };
      }
      return null; // pushbutton → ignoré (pas de valeur à remplir)
    }
    if (ft === 'Ch') {
      let val = a.fieldValue;
      if (Array.isArray(val)) val = val[0];
      if (name && !(name in model)) model[name] = val == null ? '' : String(val);
      return { kind: a.combo ? 'select' : 'listbox', a, name, options: a.options || [] };
    }
    return null;
  }

  for (let n = 1; n <= pdf.numPages; n++) {
    let anns = [];
    try { const p = await pdf.getPage(n); anns = await p.getAnnotations({ intent: 'display' }); } catch { anns = []; }
    const fields = [];
    for (const a of anns) { if (!isWidget(a)) continue; const f = collectField(a); if (f) fields.push(f); }
    fieldsByPage[n] = fields; totalFields += fields.length;
  }

  // ── Rendu page (réutilise l'approche de editor.js) ──
  let layer = null, pageW = 0, pageH = 0, curViewport = null;
  async function renderPage() {
    if (state.rendering) return; state.rendering = true;
    try {
      const page = await pdf.getPage(state.page);
      const base = page.getViewport({ scale: 1 }); pageW = base.width; pageH = base.height;
      const vp = page.getViewport({ scale: state.scale }); curViewport = vp;
      let wrap = stageInner.querySelector('.ed-page');
      if (!wrap) { wrap = elx('div', 'ed-page'); wrap.innerHTML = '<canvas class="ed-cv"></canvas><div class="ed-layer fm-layer"></div>'; stageInner.appendChild(wrap); }
      const cv = wrap.querySelector('.ed-cv'); layer = wrap.querySelector('.fm-layer');
      cv.width = Math.floor(vp.width * DPR); cv.height = Math.floor(vp.height * DPR);
      cv.style.width = wrap.style.width = layer.style.width = `${Math.floor(vp.width)}px`;
      cv.style.height = wrap.style.height = layer.style.height = `${Math.floor(vp.height)}px`;
      const ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      zoomEl.textContent = `${Math.round(state.scale * 100)}%`; pageNumInput.value = String(state.page);
      renderControls(); highlightThumb();
    } catch (e) {
      console.error('renderPage', e); toast(T.error);
    } finally {
      // Toujours réinitialiser : sinon un échec de rendu verrouille définitivement le visualiseur.
      state.rendering = false;
    }
  }

  /**
   * Relaie vers le contrôle un appui tombé sur la BOÎTE du champ (ou sur sa zone de capture
   * élargie `::before`, active en tactile) plutôt que sur la case elle-même — celle-ci ne
   * mesurant souvent que quelques pixels. On ne relaie que si l'appui n'a PAS atteint le
   * contrôle, sinon on inverserait deux fois l'état.
   */
  function relayTap(box, ctl, readOnly) {
    if (readOnly) return;
    box.addEventListener('click', (e) => { if (e.target === box) ctl.click(); });
  }

  /**
   * Applique la police d'un contrôle de formulaire, en points PDF, avec garde anti-zoom iOS.
   *
   * `px` est la taille RÉELLEMENT voulue à l'écran. Si elle est sous 16 px, Safari iOS zoome la
   * page à la mise au point et n'y revient jamais : on force alors une police EFFECTIVE de 16 px
   * et on compense par un `scale()` CSS (origine haut-gauche), en agrandissant la boîte d'autant
   * pour que le rendu affiché reste identique. Même patron qu'editor.js (objets texte).
   */
  function applyFieldFont(ctl, px, w, h) {
    if (px >= 16) { ctl.style.fontSize = px + 'px'; return; }
    const f = px / 16;
    ctl.style.fontSize = '16px';
    ctl.style.transformOrigin = 'top left';
    ctl.style.transform = `scale(${f})`;
    ctl.style.width = (w / f) + 'px';
    ctl.style.height = (h / f) + 'px';
  }

  // ── Couche de contrôles : un VRAI input/textarea/checkbox/radio/select par champ, positionné sur le rect ──
  function renderControls() {
    if (!layer) return; layer.innerHTML = ''; layer.style.pointerEvents = 'auto';
    const fields = fieldsByPage[state.page] || [];
    for (const f of fields) {
      const a = f.a;
      // a.rect = [x1, y1, x2, y2] en coordonnées PDF. On le convertit en coordonnées canvas via le viewport courant.
      const r = curViewport.convertToViewportRectangle(a.rect);
      const x = Math.min(r[0], r[2]), y = Math.min(r[1], r[3]);
      const w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
      const box = elx('div', 'fm-field fm-' + f.kind);
      Object.assign(box.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      const ro = a.readOnly;
      if (ro) box.classList.add('fm-ro');

      if (f.kind === 'text' || f.kind === 'textarea') {
        const ctl = f.kind === 'textarea' ? elx('textarea', 'fm-in fm-in-area') : elx('input', 'fm-in');
        if (f.kind === 'text') ctl.type = 'text';
        if (a.maxLen) ctl.maxLength = a.maxLen;
        ctl.value = model[f.name] || '';
        // Taille de police EN POINTS PDF (police du champ si fournie, sinon ~ hauteur de la boîte).
        // `h` vient de convertToViewportRectangle() : il est DÉJÀ mis à l'échelle, on le ramène
        // donc en points avant de le remultiplier — sans quoi l'échelle s'appliquait deux fois
        // et tous les champs retombaient sur le plancher (8 px), illisibles et zoomés par iOS.
        const fsPt = a.fontSize ? a.fontSize : Math.min((h / state.scale) * 0.62, 16);
        applyFieldFont(ctl, fsPt * state.scale, w, h);
        if (ro) ctl.readOnly = true;
        ctl.addEventListener('input', () => { model[f.name] = ctl.value; });
        box.appendChild(ctl);
      } else if (f.kind === 'checkbox') {
        const ctl = elx('input', 'fm-cb'); ctl.type = 'checkbox';
        ctl.checked = !!model[f.name];
        if (ro) ctl.disabled = true;
        ctl.addEventListener('change', () => { model[f.name] = ctl.checked; });
        relayTap(box, ctl, ro);
        box.appendChild(ctl);
      } else if (f.kind === 'radio') {
        const ctl = elx('input', 'fm-radio'); ctl.type = 'radio';
        ctl.name = 'fmrad_' + f.name; ctl.value = f.onVal == null ? '' : String(f.onVal);
        ctl.checked = model[f.name] != null && String(model[f.name]) === String(f.onVal);
        if (ro) ctl.disabled = true;
        ctl.addEventListener('change', () => { if (ctl.checked) { model[f.name] = f.onVal; refreshRadioGroup(f.name); } });
        relayTap(box, ctl, ro);
        box.appendChild(ctl);
      } else if (f.kind === 'select' || f.kind === 'listbox') {
        const ctl = elx('select', 'fm-in fm-select');
        if (f.kind === 'select') { const opt = elx('option'); opt.value = ''; opt.textContent = ''; ctl.appendChild(opt); }
        for (const o of f.options) {
          const opt = elx('option'); opt.value = o.exportValue; opt.textContent = o.displayValue || o.exportValue;
          if (String(model[f.name]) === String(o.exportValue)) opt.selected = true;
          ctl.appendChild(opt);
        }
        // Idem : `h` est déjà à l'échelle, on repasse par les points PDF (cf. applyFieldFont).
        const fsPt = Math.min((h / state.scale) * 0.6, 15);
        applyFieldFont(ctl, fsPt * state.scale, w, h);
        if (ro) ctl.disabled = true;
        ctl.addEventListener('change', () => { model[f.name] = ctl.value; });
        box.appendChild(ctl);
      }
      layer.appendChild(box);
    }
  }
  // Synchronise l'état coché des autres widgets radio du même groupe (sur la page courante).
  function refreshRadioGroup(name) {
    layer.querySelectorAll(`.fm-radio[name="fmrad_${CSS.escape(name)}"]`).forEach((el) => {
      el.checked = model[name] != null && String(model[name]) === el.value;
    });
  }

  // ── Vignettes (réutilise editor.js) ──
  async function buildThumbs() {
    for (let n = 1; n <= pdf.numPages; n++) { const it = elx('button', 'ed-thumb'); it.dataset.n = String(n); it.innerHTML = `<span class="ed-thumb-cv"></span><span class="ed-thumb-n">${n}</span>`; it.onclick = () => goTo(n); thumbsEl.appendChild(it); }
    for (let n = 1; n <= pdf.numPages; n++) { const page = await pdf.getPage(n); const vp = page.getViewport({ scale: 1 }); const tw = 132, v = page.getViewport({ scale: (tw / vp.width) * DPR }); const c = elx('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height); c.style.width = tw + 'px'; c.style.height = Math.floor(v.height / DPR) + 'px'; await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const slot = thumbsEl.querySelector(`.ed-thumb[data-n="${n}"] .ed-thumb-cv`); if (slot) slot.appendChild(c); }
  }
  function highlightThumb() { thumbsEl.querySelectorAll('.ed-thumb').forEach((t) => t.classList.toggle('is-active', t.dataset.n === String(state.page))); const a = thumbsEl.querySelector('.ed-thumb.is-active'); if (a) a.scrollIntoView({ block: 'nearest' }); }

  // ── Nav / zoom ──
  async function goTo(n) { n = Math.max(1, Math.min(pdf.numPages, n | 0)); if (n === state.page && layer) return; state.page = n; await renderPage(); }
  async function setScale(s, keepFit = false) { state.scale = Math.max(0.2, Math.min(5, s)); if (!keepFit) state.fit = false; await renderPage(); }
  async function fitWidth() { const page = await pdf.getPage(state.page); const vp = page.getViewport({ scale: 1 }); const st = $('.ed-stage'); state.fit = true; await setScale(Math.max(0.2, Math.min(2.2, Math.min((st.clientWidth - 56) / vp.width, (st.clientHeight - 48) / vp.height))), true); }

  // ── Évènements ──
  $('.ed-close').onclick = destroy;
  $('.ed-bar-c').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b) return; ({ prev: () => goTo(state.page - 1), next: () => goTo(state.page + 1), zin: () => setScale(state.scale * 1.2), zout: () => setScale(state.scale / 1.2), fit: fitWidth }[b.dataset.act] || (() => {}))(); });
  pageNumInput.addEventListener('change', () => goTo(parseInt(pageNumInput.value, 10) || 1));
  function onKey(e) { const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) { if (e.key === 'Escape') e.target.blur(); return; } if (e.key === 'Escape') destroy(); else if (e.key === 'ArrowRight') goTo(state.page + 1); else if (e.key === 'ArrowLeft') goTo(state.page - 1); }
  let rT; function onResize() { clearTimeout(rT); rT = setTimeout(() => { if (state.fit) fitWidth(); }, 150); }
  window.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
  $('.ed-stage').addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setScale(state.scale * (e.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });

  function toast(msg) { const old = root.querySelector('.ed-toast'); if (old) old.remove(); const t = elx('div', 'ed-toast', msg); root.appendChild(t); setTimeout(() => t.classList.add('ed-toast-out'), 4200); setTimeout(() => t.remove(), 5000); }

  // ── Export (pdf-lib, 100 % navigateur) ──
  let exporting = false;
  async function doExport() {
    if (exporting) return; exporting = true; const btn = $('.fm-save'); btn.disabled = true;
    try {
      // NB : le build pdf-lib est minifié → `constructor.name` est mutilé. On teste donc le TYPE via
      // `instanceof` sur les classes importées (fiable) plutôt que par leur nom.
      const { PDFDocument, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, StandardFonts, PDFName } = await import('/vendor/pdf-lib/pdf-lib.esm.min.js');
      const doc = await PDFDocument.load(state.srcBytes);
      const form = doc.getForm();
      const helv = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      try { await document.fonts.ready; } catch { /* polices déjà prêtes */ }

      // Pont nom → widgets (page, rect…) depuis la détection PDF.js : un champ texte dont la valeur
      // n'est pas encodable WinAnsi (arabe/chinois/turc İ/cyrillique…) est CUIT en image sur le rect
      // de chacun de ses widgets (un même champ peut apparaître sur plusieurs pages).
      const widgetsByName = {};
      for (const n of Object.keys(fieldsByPage)) {
        for (const f of fieldsByPage[n]) {
          if ((f.kind !== 'text' && f.kind !== 'textarea') || !f.name) continue;
          (widgetsByName[f.name] = widgetsByName[f.name] || []).push({ page: parseInt(n, 10), a: f.a, multiLine: f.kind === 'textarea' });
        }
      }

      let rasterCount = 0;
      const INSET = 2; // points — retrait dans le rect du champ
      // Rastérise la valeur (shaping/bidi gérés par le canvas) et la dessine sur chaque widget du champ.
      async function bakeField(name, value) {
        const widgets = widgetsByName[name] || [];
        if (!widgets.length) return false;
        const w0 = widgets[0].a;
        const h0 = Math.abs(w0.rect[3] - w0.rect[1]);
        const fs = w0.fontSize || Math.min(h0 * 0.62, 16);
        const multi = widgets.some((w) => w.multiLine);
        const r = multi
          ? rasterLines(value, { wPt: Math.max(8, Math.abs(w0.rect[2] - w0.rect[0]) - INSET * 2), sz: fs, color: '#17130e' })
          : rasterText(value, { sz: fs, color: '#17130e', bold: false });
        const png = await doc.embedPng(r.bytes); // UNE image par champ, réutilisée sur chaque widget
        const rtl = RTL_RE.test(value);
        for (const w of widgets) {
          const page = pages[w.page - 1]; if (!page) continue;
          const [x1, y1, x2, y2] = w.a.rect; // déjà en points PDF, origine bas-gauche
          const xMin = Math.min(x1, x2), yMin = Math.min(y1, y2);
          const wR = Math.abs(x2 - x1), hR = Math.abs(y2 - y1);
          // Réduction homothétique si l'image dépasse le rect (insets compris).
          const k = Math.min(1, Math.max(1, wR - INSET * 2) / r.wPt, Math.max(1, hR - INSET * 2) / r.hPt);
          const wD = r.wPt * k, hD = r.hPt * k;
          // Quadding /Q : 0|absent = gauche, 1 = centre, 2 = droite ; RTL sans quadding explicite → droite.
          const q = w.a.textAlignment === 1 ? 1 : w.a.textAlignment === 2 ? 2 : (w.a.textAlignment == null && rtl ? 2 : 0);
          const x = q === 1 ? xMin + (wR - wD) / 2 : q === 2 ? xMin + wR - INSET - wD : xMin + INSET;
          // Multi-ligne : empilé depuis le HAUT du rect ; mono-ligne : centré verticalement.
          const y = multi ? yMin + hR - INSET - hD : yMin + (hR - hD) / 2;
          page.drawImage(png, { x, y, width: wD, height: hD });
        }
        return true;
      }

      for (const field of form.getFields()) {
        const name = field.getName();
        if (!(name in model)) continue;
        const v = model[name];
        try {
          if (field instanceof PDFTextField) {
            const s = v == null ? '' : String(v);
            // Test d'encodabilité SANS les sauts de ligne : WinAnsi lève sur \n (0x0a) alors que
            // setText/les apparences les gèrent (multiLine) — sinon du latin multiligne serait cuit à tort.
            try { helv.widthOfTextAtSize(s.replace(/\r?\n/g, ' '), 12); field.setText(s); }
            catch {
              // Repli : valeur non encodable WinAnsi → image au rect, champ vidé + verrouillé
              // (la valeur est cuite dans la page ; on évite une double saisie par-dessus).
              if (await bakeField(name, s)) {
                rasterCount += 1;
                try { field.setText(''); } catch {}
                try { field.enableReadOnly(); } catch {}
                // Fond opaque du widget (/MK /BG) retiré : sinon l'apparence (vide) régénérée serait
                // peinte AU-DESSUS du contenu de page et masquerait l'image cuite (idem après aplatissement).
                try { for (const wgt of field.acroField.getWidgets()) { const mk = wgt.dict.lookup(PDFName.of('MK')); if (mk && mk.delete) mk.delete(PDFName.of('BG')); } } catch {}
              }
            }
          }
          else if (field instanceof PDFCheckBox) { if (v) field.check(); else field.uncheck(); }
          else if (field instanceof PDFRadioGroup) { if (v != null && v !== '') field.select(String(v)); else field.clear(); }
          else if (field instanceof PDFDropdown) { if (v != null && v !== '') field.select(String(v)); else field.clear(); }
          else if (field instanceof PDFOptionList) { if (v != null && v !== '') field.select(String(v)); else field.clear(); }
        } catch (err) { /* valeur incompatible avec un champ → on ignore ce champ */ }
      }
      // Apparences PAR champ (jamais en global) : un champ non régénérable (ex. options non latines
      // pré-existantes d'une liste) est ignoré silencieusement au lieu de faire échouer tout l'export.
      for (const field of form.getFields()) {
        try {
          // Même critère que l'ancien form.updateFieldAppearances() : ne régénérer QUE les champs
          // modifiés ou sans apparence (on ne touche pas l'apparence personnalisée d'un champ intact).
          if (typeof field.needsAppearancesUpdate === 'function' && !field.needsAppearancesUpdate()) continue;
          if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) field.updateAppearances();
          else if (typeof field.updateAppearances === 'function') field.updateAppearances(helv);
        } catch { /* apparence existante conservée telle quelle */ }
      }
      if (flattenCb.checked) { try { form.flatten({ updateFieldAppearances: false }); } catch {} }
      // updateFieldAppearances:false → save() ne relance JAMAIS l'encodage WinAnsi global (déjà fait par champ).
      const out = await doc.save({ updateFieldAppearances: false });
      const blob = new Blob([out], { type: 'application/pdf' }); const url = URL.createObjectURL(blob);
      const a = elx('a'); a.href = url; a.download = fileName + '-rempli.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (rasterCount > 0) toast(T.rasterized(rasterCount));
    } catch (e) { console.error('form export', e); alert(T.error); }
    finally { exporting = false; btn.disabled = false; }
  }
  $('.fm-save').onclick = doExport;

  await buildThumbs(); await fitWidth(); loadingEl.remove();

  // Aucun champ détecté → message clair, et on désactive l'enregistrement.
  if (totalFields === 0) {
    $('.fm-save').disabled = true; flattenCb.disabled = true;
    const msg = elx('div', 'fm-nofields', `<span class="fm-nofields-ic">${IC.lock}</span><p>${T.noFields}</p>`);
    stageInner.appendChild(msg);
  } else {
    toast(T.fieldsFound(totalFields));
  }
  return { destroy };
}
