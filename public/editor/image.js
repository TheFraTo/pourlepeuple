/**
 * Éditeur d'image (A3) — 100 % navigateur. Canvas raster.
 * Recadrer · pivoter · flouter une zone (visages/plaques) · caviarder · texte · dessin · formes. Export PNG/JPEG.
 * Modèle : `base` = canvas de l'image (les ops destructives l'aplatissent + modifient) ; `objs` = surcouches en attente.
 */
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const MIN = 6;
const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20), minus: svg('<path d="M5 12h14"/>', 20), plus: svg('<path d="M12 5v14M5 12h14"/>', 20),
  fit: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 20),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
  undo: svg('<path d="M9 14l-4-4 4-4"/><path d="M5 10h10a5 5 0 0 1 0 10h-3"/>'),
  cursor: svg('<path d="M5 3l6 16 2-7 7-2z"/>'), crop: svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>'),
  rotate: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'), text: svg('<path d="M5 5h14M12 5v14M9 19h6"/>'),
  rect: svg('<rect x="4" y="6" width="16" height="12" rx="1"/>'), ellipse: svg('<ellipse cx="12" cy="12" rx="9" ry="6"/>'),
  draw: svg('<path d="M3 21c3 0 4-2 6-6s4-9 7-9 2 4-1 7-5 4-5 6 2 2 4 1"/>'),
  blur: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 9h.01M12 15h.01M15.5 12h.01M9.8 9.8h.01M14.2 14.2h.01M9.8 14.2h.01M14.2 9.8h.01"/>'),
  blurbrush: svg('<path d="M15.5 3.5a2.1 2.1 0 0 1 3 3L9 16l-4 1 1-4z"/><path d="M5 17c-1.2 1-1.2 3-2.5 4 2-.6 3.8-.4 5-1.8"/>'),
  redact: svg('<rect x="3.5" y="8" width="17" height="8" rx="1" fill="currentColor"/>'),
  trash: svg('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m1 0v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7"/>'),
};

const STR_FR = {
  title: 'Éditeur d’image', subtitle: 'Image', close: 'Fermer', save: 'Enregistrer', fit: 'Ajuster', zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière',
  undo: 'Annuler', select: 'Sélectionner', crop: 'Rogner', rotate: 'Pivoter', text: 'Texte', draw: 'Dessin libre', rect: 'Rectangle', ellipse: 'Ellipse',
  blur: 'Flouter', blurbrush: 'Pinceau flou', redact: 'Caviarder', del: 'Supprimer', color: 'Couleur', size: 'Taille', newtext: 'Votre texte',
  cropApply: 'Recadrer', cropCancel: 'Annuler', hintBlur: 'Dessinez sur les visages ou zones à flouter.', hintRedact: 'Dessinez sur les zones à masquer (noir).',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement de l’image…', error: 'Impossible d’ouvrir cette image.',
};
const IMG_I18N = {
  en: { title: 'Image editor', subtitle: 'Image', close: 'Close', save: 'Save', fit: 'Fit', zoomIn: 'Zoom in', zoomOut: 'Zoom out', undo: 'Undo', select: 'Select', crop: 'Crop', rotate: 'Rotate', text: 'Text', draw: 'Free draw', rect: 'Rectangle', ellipse: 'Ellipse', blur: 'Blur', blurbrush: 'Blur brush', redact: 'Redact', del: 'Delete', color: 'Color', size: 'Size', newtext: 'Your text', cropApply: 'Crop', cropCancel: 'Cancel', hintBlur: 'Draw over faces or areas to blur.', hintRedact: 'Draw over areas to black out.', privacy: '100% in your browser — nothing is uploaded', loading: 'Loading image…', error: 'Could not open this image.' },
  es: { title: 'Editor de imagen', subtitle: 'Imagen', close: 'Cerrar', save: 'Guardar', fit: 'Ajustar', zoomIn: 'Acercar', zoomOut: 'Alejar', undo: 'Deshacer', select: 'Seleccionar', crop: 'Recortar', rotate: 'Girar', text: 'Texto', draw: 'Dibujo libre', rect: 'Rectángulo', ellipse: 'Elipse', blur: 'Difuminar', blurbrush: 'Pincel de desenfoque', redact: 'Censurar', del: 'Eliminar', color: 'Color', size: 'Tamaño', newtext: 'Tu texto', cropApply: 'Recortar', cropCancel: 'Cancelar', hintBlur: 'Dibuja sobre las caras o zonas a difuminar.', hintRedact: 'Dibuja sobre las zonas a tapar (negro).', privacy: '100 % en tu navegador — no se envía nada', loading: 'Cargando la imagen…', error: 'No se pudo abrir esta imagen.' },
  ar: { title: 'محرر الصور', subtitle: 'صورة', close: 'إغلاق', save: 'حفظ', fit: 'ملاءمة', zoomIn: 'تكبير', zoomOut: 'تصغير', undo: 'تراجع', select: 'تحديد', crop: 'اقتصاص', rotate: 'تدوير', text: 'نص', draw: 'رسم حر', rect: 'مستطيل', ellipse: 'بيضاوي', blur: 'تمويه', blurbrush: 'فرشاة التمويه', redact: 'حجب', del: 'حذف', color: 'اللون', size: 'الحجم', newtext: 'نصك', cropApply: 'اقتصاص', cropCancel: 'إلغاء', hintBlur: 'ارسم فوق الوجوه أو المناطق المراد تمويهها.', hintRedact: 'ارسم فوق المناطق المراد حجبها (أسود).', privacy: '100% في متصفحك — لا يتم إرسال أي شيء', loading: 'جارٍ تحميل الصورة…', error: 'تعذّر فتح هذه الصورة.' },
  zh: { title: '图片编辑器', subtitle: '图片', close: '关闭', save: '保存', fit: '适应', zoomIn: '放大', zoomOut: '缩小', undo: '撤销', select: '选择', crop: '裁剪', rotate: '旋转', text: '文字', draw: '自由绘制', rect: '矩形', ellipse: '椭圆', blur: '模糊', blurbrush: '模糊画笔', redact: '涂黑', del: '删除', color: '颜色', size: '大小', newtext: '您的文字', cropApply: '裁剪', cropCancel: '取消', hintBlur: '在要模糊的人脸或区域上绘制。', hintRedact: '在要遮盖的区域上绘制（黑色）。', privacy: '100% 在您的浏览器中完成 — 不上传任何内容', loading: '正在加载图片…', error: '无法打开此图片。' },
  tr: { title: 'Görüntü düzenleyici', subtitle: 'Görüntü', close: 'Kapat', save: 'Kaydet', fit: 'Sığdır', zoomIn: 'Yakınlaştır', zoomOut: 'Uzaklaştır', undo: 'Geri al', select: 'Seç', crop: 'Kırp', rotate: 'Döndür', text: 'Metin', draw: 'Serbest çizim', rect: 'Dikdörtgen', ellipse: 'Elips', blur: 'Bulanıklaştır', blurbrush: 'Bulanıklık fırçası', redact: 'Karart', del: 'Sil', color: 'Renk', size: 'Boyut', newtext: 'Metniniz', cropApply: 'Kırp', cropCancel: 'İptal', hintBlur: 'Bulanıklaştırılacak yüzlerin veya alanların üzerine çizin.', hintRedact: 'Karartılacak alanların üzerine çizin (siyah).', privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', loading: 'Görüntü yükleniyor…', error: 'Bu görüntü açılamadı.' },
};

let UID = 0;
const DRAG = { rect: 1, ellipse: 1, blur: 1, redact: 1 };

export async function mountImageEditor(file, opts = {}) {
  const T = Object.assign({}, STR_FR, IMG_I18N[opts.locale] || {});
  const fileName = (file.name || 'image').replace(/\.[^.]+$/, '');
  const root = elx('div', 'ed-root im-root'); if (opts.rtl) root.dir = 'rtl';
  const tool = (t, ic) => `<button class="ed-tool" data-tool="${t}" title="${T[t]}">${ic}</button>`;
  root.innerHTML = `
    <header class="ed-bar">
      <div class="ed-bar-l"><button class="ed-btn ed-close" title="${T.close}">${IC.close}</button>
        <span class="ed-title"><strong>${T.title}</strong><span class="ed-sub">${T.subtitle}</span></span></div>
      <div class="ed-bar-c">
        <button class="ed-btn" data-act="zout" title="${T.zoomOut}">${IC.minus}</button><span class="ed-zoom">100%</span><button class="ed-btn" data-act="zin" title="${T.zoomIn}">${IC.plus}</button>
        <button class="ed-btn" data-act="fit" title="${T.fit}">${IC.fit}</button></div>
      <div class="ed-bar-r"><span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save im-save" title="${T.save}">${IC.save}<span>${T.save}</span></button></div>
    </header>
    <div class="ed-tools">
      <button class="ed-btn" data-act="undo" title="${T.undo}" disabled>${IC.undo}</button><span class="ed-sep"></span>
      <button class="ed-tool is-active" data-tool="select" title="${T.select}">${IC.cursor}</button>
      ${tool('crop', IC.crop)}<button class="ed-tool" data-act="rotate" title="${T.rotate}">${IC.rotate}</button><span class="ed-sep"></span>
      ${tool('text', IC.text)}${tool('draw', IC.draw)}${tool('rect', IC.rect)}${tool('ellipse', IC.ellipse)}<span class="ed-sep"></span>
      ${tool('blur', IC.blur)}${tool('blurbrush', IC.blurbrush)}${tool('redact', IC.redact)}<span class="ed-sep"></span>
      <span class="ed-props"><input class="ed-color" type="color" value="#e0392b" title="${T.color}"/><input class="ed-size" type="number" min="1" max="240" value="20" title="${T.size}"/></span>
      <span class="ed-sep"></span><button class="ed-btn ed-del" data-act="del" title="${T.del}" disabled>${IC.trash}</button>
    </div>
    <div class="ed-body"><main class="ed-stage"><div class="im-wrap"><canvas class="im-cv"></canvas><div class="ed-layer im-layer"></div></div></main></div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const $ = (s) => root.querySelector(s);
  const stage = $('.ed-stage'), wrap = $('.im-wrap'), view = $('.im-cv'), layer = $('.im-layer'), loadingEl = $('.ed-loading');
  const colorIn = $('.ed-color'), sizeIn = $('.ed-size'), zoomEl = $('.ed-zoom');

  const state = { tool: 'select', sel: null, editing: null, scale: 1, fit: true, cropBox: null, style: { color: '#e0392b', size: 20 } };
  let objs = [];
  const undo = [];
  const find = (id) => objs.find((o) => o.id === id);
  function destroy() { document.body.style.overflow = prevOv; root.remove(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); }
  function onKey(e) { const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || e.target.isContentEditable) { if (e.key === 'Escape') { commitEdit(); renderObjs(); } return; } if (e.key === 'Escape') { state.sel ? select(null) : destroy(); } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel) { e.preventDefault(); deleteSel(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); } }
  window.addEventListener('keydown', onKey);
  $('.ed-close').onclick = destroy;

  // base = canvas image
  const base = document.createElement('canvas'); const bctx = base.getContext('2d');
  try {
    const url = URL.createObjectURL(file);
    const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = url; });
    base.width = im.naturalWidth; base.height = im.naturalHeight; bctx.drawImage(im, 0, 0); URL.revokeObjectURL(url);
  } catch (e) { loadingEl.innerHTML = `<p class="ed-err">${T.error}</p>`; return { destroy }; }

  // Chaque snapshot stocke un PNG pleine résolution (data URL) → sur de grandes images, ~50-150 Mo par
  // entrée. Le plafond est ramené de 30 à 12 pour limiter l'empreinte mémoire (au pire ~0,6-1,8 Go → ~0,2-0,7 Go).
  // NB : snapshot() est appelé de façon SYNCHRONE (deleteSel, annulation d'une création trop petite via
  // undo.pop()) ; passer à un Blob asynchrone (toBlob) imposerait de rendre tous ces appels async et de
  // gérer les courses — risqué. On garde donc la data URL synchrone et on borne par le nombre d'entrées.
  function snapshot() { undo.push({ img: base.toDataURL('image/png'), objs: clone(objs) }); if (undo.length > 12) undo.shift(); refresh(); }
  async function doUndo() { commitEdit(); if (!undo.length) return; const s = undo.pop(); const im = await new Promise((r) => { const x = new Image(); x.onload = () => r(x); x.src = s.img; }); base.width = im.naturalWidth; base.height = im.naturalHeight; bctx.clearRect(0, 0, base.width, base.height); bctx.drawImage(im, 0, 0); objs = clone(s.objs); state.sel = null; state.cropBox = null; await fit(); refresh(); }
  function refresh() { $('[data-act="undo"]').disabled = !undo.length; $('.ed-del').disabled = !state.sel; }

  // ── rendu ──
  function draw() {
    const sc = state.scale; view.width = Math.floor(base.width * sc * DPR); view.height = Math.floor(base.height * sc * DPR);
    view.style.width = wrap.style.width = layer.style.width = Math.floor(base.width * sc) + 'px';
    view.style.height = wrap.style.height = layer.style.height = Math.floor(base.height * sc) + 'px';
    const ctx = view.getContext('2d'); ctx.setTransform(sc * DPR, 0, 0, sc * DPR, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.clearRect(0, 0, base.width, base.height); ctx.drawImage(base, 0, 0);
    zoomEl.textContent = Math.round(sc * 100) + '%'; renderObjs();
  }
  function renderObjs() {
    layer.innerHTML = ''; layer.style.pointerEvents = 'auto'; const sc = state.scale;
    layer.style.cursor = state.tool === 'select' ? 'default' : state.tool === 'text' ? 'text' : 'crosshair';
    for (const o of objs) {
      const d = elx('div', 'ed-obj ed-obj-' + o.type); d.dataset.id = o.id; const sw = Math.max(1, (o.size || 2) * sc);
      Object.assign(d.style, { left: o.x * sc + 'px', top: o.y * sc + 'px', width: o.w * sc + 'px', height: o.h * sc + 'px' });
      if (o.type === 'rect' || o.type === 'ellipse') { d.style.border = `${sw}px solid ${o.color}`; if (o.type === 'ellipse') d.style.borderRadius = '50%'; }
      else if (o.type === 'blur') { d.style.background = 'rgba(27,58,143,.12)'; d.style.backdropFilter = `blur(${Math.max(2, o.size * sc)}px)`; d.style.border = '1px solid rgba(27,58,143,.4)'; }
      else if (o.type === 'redact') { d.style.background = '#000'; }
      else if (o.type === 'text') { Object.assign(d.style, { height: 'auto', minHeight: (o.size * 1.25 * sc) + 'px', color: o.color, fontSize: (o.size * sc) + 'px', fontFamily: 'Archivo,system-ui,sans-serif', fontWeight: '700', lineHeight: '1.25', padding: '2px 3px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }); d.textContent = o.text || ''; if (o.id === state.editing) { d.contentEditable = 'true'; d.classList.add('is-edit'); } }
      else if (o.type === 'draw') { const w = o.w * sc, h = o.h * sc; d.innerHTML = `<svg width="${w}" height="${h}" style="display:block;overflow:visible"><polyline points="${o.points.map((p) => `${p[0] * w},${p[1] * h}`).join(' ')}" fill="none" stroke="${o.color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
      if (o.id === state.sel && o.id !== state.editing) { d.classList.add('is-sel'); for (const hh of ['nw', 'ne', 'se', 'sw']) { const s = elx('span', 'ed-h ed-h-' + hh); s.dataset.h = hh; d.appendChild(s); } }
      layer.appendChild(d);
      if (o.type === 'text') o.h = d.offsetHeight / sc;
      if (o.id === state.editing) { const dd = d; requestAnimationFrame(() => { try { const r = document.createRange(); r.selectNodeContents(dd); const s = getSelection(); s.removeAllRanges(); s.addRange(r); dd.focus(); } catch (e) {} }); }
    }
    renderCrop(); refresh();
  }
  function commitEdit() { if (!state.editing) return; const id = state.editing; const d = layer.querySelector(`.ed-obj[data-id="${id}"]`); const o = find(id); if (d && o) o.text = d.innerText.replace(/\n$/, ''); state.editing = null; if (o && o.type === 'text' && !(o.text || '').trim()) { const i = objs.indexOf(o); if (i >= 0) objs.splice(i, 1); if (state.sel === id) state.sel = null; } }
  function select(id) { if (id !== state.editing) commitEdit(); state.sel = id; renderObjs(); }
  function deleteSel() { if (!state.sel) return; commitEdit(); snapshot(); const i = objs.findIndex((o) => o.id === state.sel); if (i >= 0) objs.splice(i, 1); state.sel = null; renderObjs(); }

  // ── recadrage (cadre + masque + Appliquer) ──
  function renderCrop() {
    const old = layer.querySelector('.ed-crop'); if (old) old.remove();
    let bar = root.querySelector('.im-cropbar'); if (bar) bar.remove();
    if (state.tool !== 'crop' || !state.cropBox) return;
    const sc = state.scale, cb = state.cropBox; const c = elx('div', 'ed-crop');
    Object.assign(c.style, { left: cb.x * sc + 'px', top: cb.y * sc + 'px', width: cb.w * sc + 'px', height: cb.h * sc + 'px' });
    c.innerHTML = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => `<span class="ed-crop-h ed-crop-${h}" data-ch="${h}"></span>`).join('');
    layer.appendChild(c);
    const drag = (e, mode, h) => { e.preventDefault(); e.stopPropagation(); if (e.pointerId != null) { try { c.setPointerCapture(e.pointerId); } catch {} } const pid = e.pointerId, sx = e.clientX, sy = e.clientY, o = { ...state.cropBox };
      const mv = (ev) => { const dx = (ev.clientX - sx) / sc, dy = (ev.clientY - sy) / sc; let x = o.x, y = o.y, w = o.w, ht = o.h;
        if (mode === 'move') { x = clamp(o.x + dx, 0, base.width - o.w); y = clamp(o.y + dy, 0, base.height - o.h); }
        else { if (h.includes('e')) w = clamp(o.w + dx, 24, base.width - o.x); if (h.includes('s')) ht = clamp(o.h + dy, 24, base.height - o.y); if (h.includes('w')) { w = clamp(o.w - dx, 24, o.x + o.w); x = o.x + o.w - w; } if (h.includes('n')) { ht = clamp(o.h - dy, 24, o.y + o.h); y = o.y + o.h - ht; } }
        state.cropBox = { x, y, w, h: ht }; renderCrop(); };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (pid != null) { try { c.releasePointerCapture(pid); } catch {} } };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); };
    c.addEventListener('pointerdown', (e) => { const hd = e.target.closest('.ed-crop-h'); drag(e, hd ? 'resize' : 'move', hd && hd.dataset.ch); });
    bar = elx('div', 'im-cropbar', `<button class="ed-btn im-cropok">${T.cropApply}</button><button class="ed-btn im-cropno">${T.cropCancel}</button>`);
    root.appendChild(bar);
    bar.querySelector('.im-cropok').onclick = () => { applyCrop(); };
    bar.querySelector('.im-cropno').onclick = () => { state.cropBox = null; setTool('select'); };
  }
  function applyCrop() {
    const cb = state.cropBox; if (!cb) return; flatten(); snapshot();
    const x = Math.round(cb.x), y = Math.round(cb.y), w = Math.round(cb.w), h = Math.round(cb.h);
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').drawImage(base, x, y, w, h, 0, 0, w, h);
    base.width = w; base.height = h; bctx.clearRect(0, 0, w, h); bctx.drawImage(tmp, 0, 0);
    state.cropBox = null; state.sel = null; setTool('select'); fit();
  }
  function rotate90() { flatten(); snapshot(); const w = base.height, h = base.width; const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; const tx = tmp.getContext('2d'); tx.translate(w, 0); tx.rotate(Math.PI / 2); tx.drawImage(base, 0, 0); base.width = w; base.height = h; bctx.clearRect(0, 0, w, h); bctx.drawImage(tmp, 0, 0); state.sel = null; fit(); }

  // aplatit les surcouches dans `base` (avant une op destructive ou à l'export)
  function flatten(target = bctx) { for (const o of objs) drawObj(target, o); objs = []; state.sel = null; }
  function drawObj(ctx, o) {
    ctx.save(); const lw = Math.max(1, o.size || 2);
    if (o.type === 'rect') { ctx.strokeStyle = o.color; ctx.lineWidth = lw; ctx.strokeRect(o.x + lw / 2, o.y + lw / 2, o.w - lw, o.h - lw); }
    else if (o.type === 'ellipse') { ctx.strokeStyle = o.color; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.max(1, o.w / 2 - lw / 2), Math.max(1, o.h / 2 - lw / 2), 0, 0, 7); ctx.stroke(); }
    else if (o.type === 'redact') { ctx.fillStyle = '#000'; ctx.fillRect(o.x, o.y, o.w, o.h); }
    else if (o.type === 'blur') { blurRegion(ctx.canvas, o.x, o.y, o.w, o.h, o.size); }
    else if (o.type === 'draw') { ctx.strokeStyle = o.color; ctx.lineWidth = lw; ctx.lineJoin = ctx.lineCap = 'round'; ctx.beginPath(); o.points.forEach((p, i) => { const px = o.x + p[0] * o.w, py = o.y + p[1] * o.h; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); }
    else if (o.type === 'text') { ctx.fillStyle = o.color; ctx.textBaseline = 'top'; ctx.font = `700 ${o.size}px Archivo,system-ui,sans-serif`; (o.text || '').split('\n').forEach((ln, i) => ctx.fillText(ln, o.x + 2, o.y + 2 + i * o.size * 1.25)); }
    ctx.restore();
  }
  function blurRegion(cv, x, y, w, h, radius) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); if (w < 2 || h < 2) return;
    const r = radius ? clamp(Math.round(radius), 2, 80) : clamp(Math.round(Math.min(w, h) * 0.12), 5, 40);
    const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; const tx = tmp.getContext('2d'); tx.filter = `blur(${r}px)`; tx.drawImage(cv, 0, 0);
    const c = cv.getContext('2d'); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.drawImage(tmp, 0, 0); c.restore();
  }

  // ── pointeur ──
  let drag = null;
  const pt = (e) => { const r = layer.getBoundingClientRect(); return { x: (e.clientX - r.left) / state.scale, y: (e.clientY - r.top) / state.scale }; };
  function onDown(e) {
    if (e.button || e.target.isContentEditable) return; if (state.tool === 'crop') return;
    const handle = e.target.closest('.ed-h'), objEl = e.target.closest('.ed-obj'), p = pt(e);
    if (handle && objEl) { const o = find(objEl.dataset.id); snapshot(); drag = { mode: 'resize', id: o.id, h: handle.dataset.h, sx: p.x, sy: p.y, orig: { x: o.x, y: o.y, w: o.w, h: o.h } }; }
    else if (objEl && state.tool === 'select') { const o = find(objEl.dataset.id); select(o.id); snapshot(); drag = { mode: 'move', id: o.id, sx: p.x, sy: p.y, orig: { x: o.x, y: o.y } }; }
    else if (state.tool === 'text') { commitEdit(); snapshot(); const o = { id: 'o' + (++UID), type: 'text', x: p.x, y: p.y, w: 200, h: state.style.size * 1.6, text: '', color: state.style.color, size: state.style.size }; objs.push(o); state.sel = o.id; state.editing = o.id; setActive('select'); state.tool = 'select'; renderObjs(); e.preventDefault(); return; }
    else if (state.tool === 'draw') { snapshot(); drag = { mode: 'draw', pts: [[p.x, p.y]], id: 'o' + (++UID) }; }
    else if (state.tool === 'blurbrush') { snapshot(); drag = { mode: 'blurbrush', pts: [[p.x, p.y]] }; }
    else if (DRAG[state.tool]) { commitEdit(); snapshot(); const o = { id: 'o' + (++UID), type: state.tool, x: p.x, y: p.y, w: 0, h: 0, color: state.style.color, size: state.tool === 'redact' ? 0 : state.style.size }; objs.push(o); state.sel = o.id; drag = { mode: 'create', id: o.id, sx: p.x, sy: p.y }; }
    else { select(null); return; }
    // Capture du pointeur (tactile) sur le calque : garde le suivi quand le doigt sort de l'élément.
    if (layer && e.pointerId != null) { try { layer.setPointerCapture(e.pointerId); drag && (drag.pid = e.pointerId); } catch {} }
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); e.preventDefault();
  }
  function onMove(e) {
    if (!drag) return; const p = pt(e);
    if (drag.mode === 'draw') { drag.pts.push([p.x, p.y]); drawPreview(drag.pts); return; }
    if (drag.mode === 'blurbrush') { drag.pts.push([p.x, p.y]); let g = layer.querySelector('.ed-drawprev'); if (!g) { g = elx('div', 'ed-drawprev'); g.style.cssText = 'position:absolute;inset:0;pointer-events:none'; layer.appendChild(g); } const sc = state.scale; const pp = drag.pts.map((q) => (q[0] * sc) + ',' + (q[1] * sc)).join(' '); g.innerHTML = '<svg width="100%" height="100%" style="overflow:visible"><polyline points="' + pp + '" fill="none" stroke="rgba(27,58,143,.35)" stroke-width="' + Math.max(2, 2 * state.style.size * sc) + '" stroke-linecap="round" stroke-linejoin="round"/></svg>'; return; }
    const o = find(drag.id); if (!o) return; const dx = p.x - drag.sx, dy = p.y - drag.sy;
    if (drag.mode === 'move') { o.x = clamp(drag.orig.x + dx, -o.w / 2, base.width - o.w / 2); o.y = clamp(drag.orig.y + dy, -o.h / 2, base.height - o.h / 2); }
    else if (drag.mode === 'create') { o.x = Math.min(drag.sx, p.x); o.y = Math.min(drag.sy, p.y); o.w = Math.abs(p.x - drag.sx); o.h = Math.abs(p.y - drag.sy); }
    else if (drag.mode === 'resize') { let { x, y, w, h } = drag.orig, hd = drag.h; if (hd.includes('e')) w = Math.max(MIN, drag.orig.w + dx); if (hd.includes('s')) h = Math.max(MIN, drag.orig.h + dy); if (hd.includes('w')) { w = Math.max(MIN, drag.orig.w - dx); x = drag.orig.x + drag.orig.w - w; } if (hd.includes('n')) { h = Math.max(MIN, drag.orig.h - dy); y = drag.orig.y + drag.orig.h - h; } Object.assign(o, { x, y, w, h }); }
    renderObjs();
  }
  function drawPreview(pts) { let g = layer.querySelector('.ed-drawprev'); if (!g) { g = elx('div', 'ed-drawprev'); g.style.cssText = 'position:absolute;inset:0;pointer-events:none'; layer.appendChild(g); } const sc = state.scale; g.innerHTML = `<svg width="100%" height="100%" style="overflow:visible"><polyline points="${pts.map((p) => `${p[0] * sc},${p[1] * sc}`).join(' ')}" fill="none" stroke="${state.style.color}" stroke-width="${Math.max(1, state.style.size * sc)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
  function onUp() {
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
    if (layer && drag && drag.pid != null) { try { layer.releasePointerCapture(drag.pid); } catch {} }
    if (drag && drag.mode === 'create') { const o = find(drag.id); if (o && (o.w < MIN || o.h < MIN)) { objs.splice(objs.indexOf(o), 1); state.sel = null; undo.pop(); refresh(); } else setTool('select'); renderObjs(); }
    else if (drag && drag.mode === 'draw') { const pts = drag.pts; const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x || 1, h = Math.max(...ys) - y || 1; if (pts.length > 1 && (w > 2 || h > 2)) { objs.push({ id: drag.id, type: 'draw', x, y, w, h, color: state.style.color, size: state.style.size, points: pts.map((p) => [(p[0] - x) / w, (p[1] - y) / h]) }); state.sel = drag.id; setTool('select'); } else undo.pop(); const pv = layer.querySelector('.ed-drawprev'); if (pv) pv.remove(); renderObjs(); }
    else if (drag && drag.mode === 'blurbrush') { blurStroke(drag.pts, state.style.size); const pv = layer.querySelector('.ed-drawprev'); if (pv) pv.remove(); setTool('select'); draw(); }
    drag = null;
  }
  // Pinceau de flou : floute l'union des cercles le long du tracé, directement dans `base` (cuit ; annulable via snapshot).
  function blurStroke(pts, r) {
    if (!pts || !pts.length) return; r = Math.max(4, r);
    const xs = pts.map((p) => p[0]); if (Math.min(base.width, Math.ceil(Math.max(...xs) + r)) - Math.max(0, Math.floor(Math.min(...xs) - r)) < 1) return;
    const tmp = document.createElement('canvas'); tmp.width = base.width; tmp.height = base.height;
    const tx = tmp.getContext('2d'); tx.filter = `blur(${clamp(Math.round(r * 0.7), 2, 80)}px)`; tx.drawImage(base, 0, 0);
    bctx.save(); bctx.beginPath(); for (const p of pts) { bctx.moveTo(p[0] + r, p[1]); bctx.arc(p[0], p[1], r, 0, Math.PI * 2); } bctx.clip(); bctx.drawImage(tmp, 0, 0); bctx.restore();
  }

  // ── outils / zoom ──
  function setActive(t) { root.querySelectorAll('.ed-tool').forEach((b) => b.classList.toggle('is-active', b.dataset.tool === t)); }
  function setTool(t) { if (t !== 'text') commitEdit(); if (state.tool === 'crop' && t !== 'crop') state.cropBox = null; state.tool = t; setActive(t); if (t === 'crop' && !state.cropBox) { state.cropBox = { x: base.width * 0.08, y: base.height * 0.08, w: base.width * 0.84, h: base.height * 0.84 }; } renderObjs(); if (t === 'blur' || t === 'blurbrush') toast(T.hintBlur); if (t === 'redact') toast(T.hintRedact); }
  function toast(msg) { const old = root.querySelector('.ed-toast'); if (old) old.remove(); const tt = elx('div', 'ed-toast', msg); root.appendChild(tt); setTimeout(() => tt.classList.add('ed-toast-out'), 3200); setTimeout(() => tt.remove(), 4000); }
  async function setScale(s, keepFit) { state.scale = clamp(s, 0.05, 8); if (!keepFit) state.fit = false; draw(); }
  async function fit() { const sw = stage.clientWidth - 56, sh = stage.clientHeight - 48; state.fit = true; await setScale(Math.min(sw / base.width, sh / base.height, 4), true); }

  $('.ed-bar-c').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b) return; ({ zin: () => setScale(state.scale * 1.2), zout: () => setScale(state.scale / 1.2), fit }[b.dataset.act] || (() => {}))(); });
  $('.ed-tools').addEventListener('click', (e) => { const tl = e.target.closest('.ed-tool'); const ac = e.target.closest('[data-act]'); if (tl) setTool(tl.dataset.tool); else if (ac) ({ undo: doUndo, del: deleteSel, rotate: rotate90 }[ac.dataset.act] || (() => {}))(); });
  colorIn.addEventListener('input', () => { state.style.color = colorIn.value; const o = state.sel && find(state.sel); if (o && o.color) { snapshot(); o.color = colorIn.value; renderObjs(); } });
  sizeIn.addEventListener('change', () => { state.style.size = Math.max(1, parseInt(sizeIn.value, 10) || 20); const o = state.sel && find(state.sel); if (o && o.size != null && o.type !== 'blur' && o.type !== 'redact') { snapshot(); o.size = state.style.size; renderObjs(); } });
  wrap.addEventListener('pointerdown', (e) => { if (e.target.closest('.im-layer')) onDown(e); });
  wrap.addEventListener('dblclick', (e) => { const el = e.target.closest('.ed-obj-text'); if (el) { state.sel = el.dataset.id; state.editing = el.dataset.id; renderObjs(); } });
  stage.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setScale(state.scale * (e.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });
  let rT; function onResize() { clearTimeout(rT); rT = setTimeout(() => { if (state.fit) fit(); }, 150); }
  window.addEventListener('resize', onResize);

  // ── export ──
  let exporting = false;
  $('.im-save').onclick = async () => {
    if (exporting) return; commitEdit(); exporting = true; const btn = $('.im-save'); btn.disabled = true;
    try {
      const out = document.createElement('canvas'); out.width = base.width; out.height = base.height; const oc = out.getContext('2d'); oc.drawImage(base, 0, 0);
      for (const o of objs) drawObj(oc, o);
      const jpg = /\.jpe?g$/i.test(file.name || '') || file.type === 'image/jpeg';
      const blob = await new Promise((res) => out.toBlob(res, jpg ? 'image/jpeg' : 'image/png', 0.92));
      const url = URL.createObjectURL(blob); const a = elx('a'); a.href = url; a.download = `${fileName}-modifie.${jpg ? 'jpg' : 'png'}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { console.error('image export', e); alert(T.error); }
    finally { exporting = false; $('.im-save').disabled = false; }
  };

  await fit(); loadingEl.remove();
  if (opts.tool) setTool(opts.tool);
  return { destroy };
}
