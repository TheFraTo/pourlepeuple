/**
 * Compositeur de GIF animé — 100 % navigateur. Éditeur visuel dédié à l'outil `img-to-gif`.
 *
 * Prend un TABLEAU de fichiers image (l'utilisateur peut en ajouter plusieurs). Chrome `.ed-root`
 * plein écran (comme image.js / qr.js). Bande de vignettes réordonnable (glisser-déposer HTML5,
 * comme pages.js), suppression d'une image, bouton « + ajouter des images » (multi-fichiers).
 * Contrôles : durée par image (globale + override par image), boucle (infinie / une fois),
 * largeur/hauteur de sortie + ajustement (contain/cover), qualité/tramage. Aperçu animé en direct
 * (<canvas> + requestAnimationFrame honorant les durées par image), lecture/pause.
 * Export : encodage d'un GIF animé entièrement côté client via la lib auto-hébergée
 * `/vendor/gif/gifenc.esm.min.js` (paquet npm `gifenc`, bundlé) — aucun CDN, aucun envoi réseau.
 */

import { makeSortable } from '/editor/sortable.js';

const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const MAX_SIDE = 800; // côté le plus long par défaut (plafond raisonnable)

const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  add: svg('<path d="M12 5v14M5 12h14"/>', 16),
  trash: svg('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m1 0v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7"/>', 16),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/>', 18),
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>', 18),
};

// ── i18n autonome (fr par défaut + en/es/ar/zh/tr) — tout l'habillage et les contrôles ──
const STR_FR = {
  title: 'GIF animé', subtitle: 'Composer', close: 'Fermer', export: 'Exporter le GIF', exporting: 'Encodage…',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', error: 'Impossible de créer ce GIF.',
  frames: 'Images', addImages: 'Ajouter des images', del: 'Supprimer', dragHint: 'Glissez pour réordonner.',
  empty: 'Ajoutez au moins deux images pour composer un GIF animé.',
  settings: 'Réglages', duration: 'Durée par image', loop: 'Lecture en boucle', loopOn: 'Infinie', loopOff: 'Une seule fois',
  size: 'Taille de sortie', width: 'Largeur', height: 'Hauteur', fit: 'Ajustement', fitContain: 'Contenir (bandes)', fitCover: 'Remplir (recadrer)',
  bg: 'Couleur de fond', quality: 'Qualité', dither: 'Tramage (dither)',
  preview: 'Aperçu', play: 'Lecture', pause: 'Pause', frameLabel: (n) => `Image ${n}`,
  perFrame: 'Durée de cette image (ms) — vide = durée globale', perFramePh: 'globale', ms: 'ms',
  count: (n) => `${n} image${n > 1 ? 's' : ''}`, loading: 'Préparation…',
};
const GIF_I18N = {
  en: {
    title: 'Animated GIF', subtitle: 'Composer', close: 'Close', export: 'Export GIF', exporting: 'Encoding…',
    privacy: '100% in your browser — nothing is uploaded', error: 'Could not create this GIF.',
    frames: 'Frames', addImages: 'Add images', del: 'Delete', dragHint: 'Drag to reorder.',
    empty: 'Add at least two images to compose an animated GIF.',
    settings: 'Settings', duration: 'Frame duration', loop: 'Loop playback', loopOn: 'Infinite', loopOff: 'Once',
    size: 'Output size', width: 'Width', height: 'Height', fit: 'Fit', fitContain: 'Contain (letterbox)', fitCover: 'Cover (crop)',
    bg: 'Background color', quality: 'Quality', dither: 'Dithering',
    preview: 'Preview', play: 'Play', pause: 'Pause', frameLabel: (n) => `Frame ${n}`,
    perFrame: 'This frame’s duration (ms) — empty = global', perFramePh: 'global', ms: 'ms',
    count: (n) => `${n} frame${n > 1 ? 's' : ''}`, loading: 'Preparing…',
  },
  es: {
    title: 'GIF animado', subtitle: 'Compositor', close: 'Cerrar', export: 'Exportar GIF', exporting: 'Codificando…',
    privacy: '100 % en tu navegador — no se envía nada', error: 'No se pudo crear este GIF.',
    frames: 'Imágenes', addImages: 'Añadir imágenes', del: 'Eliminar', dragHint: 'Arrastra para reordenar.',
    empty: 'Añade al menos dos imágenes para componer un GIF animado.',
    settings: 'Ajustes', duration: 'Duración por imagen', loop: 'Reproducir en bucle', loopOn: 'Infinito', loopOff: 'Una vez',
    size: 'Tamaño de salida', width: 'Anchura', height: 'Altura', fit: 'Ajuste', fitContain: 'Contener (bandas)', fitCover: 'Rellenar (recortar)',
    bg: 'Color de fondo', quality: 'Calidad', dither: 'Tramado (dither)',
    preview: 'Vista previa', play: 'Reproducir', pause: 'Pausa', frameLabel: (n) => `Imagen ${n}`,
    perFrame: 'Duración de esta imagen (ms) — vacío = global', perFramePh: 'global', ms: 'ms',
    count: (n) => `${n} imagen${n > 1 ? 'es' : ''}`, loading: 'Preparando…',
  },
  ar: {
    title: 'صورة GIF متحركة', subtitle: 'مُنشئ', close: 'إغلاق', export: 'تصدير GIF', exporting: 'جارٍ الترميز…',
    privacy: '100% في متصفحك — لا يتم إرسال أي شيء', error: 'تعذّر إنشاء صورة GIF هذه.',
    frames: 'الصور', addImages: 'إضافة صور', del: 'حذف', dragHint: 'اسحب لإعادة الترتيب.',
    empty: 'أضِف صورتين على الأقل لإنشاء صورة GIF متحركة.',
    settings: 'الإعدادات', duration: 'مدة كل صورة', loop: 'تشغيل متكرر', loopOn: 'لا نهائي', loopOff: 'مرة واحدة',
    size: 'حجم الإخراج', width: 'العرض', height: 'الارتفاع', fit: 'الملاءمة', fitContain: 'احتواء (حواف)', fitCover: 'ملء (اقتصاص)',
    bg: 'لون الخلفية', quality: 'الجودة', dither: 'التنقيط (dither)',
    preview: 'معاينة', play: 'تشغيل', pause: 'إيقاف مؤقت', frameLabel: (n) => `الصورة ${n}`,
    perFrame: 'مدة هذه الصورة (ms) — فارغ = عام', perFramePh: 'عام', ms: 'ms',
    count: (n) => `${n} صورة`, loading: 'جارٍ التحضير…',
  },
  zh: {
    title: 'GIF 动图', subtitle: '合成器', close: '关闭', export: '导出 GIF', exporting: '编码中…',
    privacy: '100% 在您的浏览器中完成 — 不上传任何内容', error: '无法创建此 GIF。',
    frames: '帧', addImages: '添加图片', del: '删除', dragHint: '拖动以重新排序。',
    empty: '至少添加两张图片以合成 GIF 动图。',
    settings: '设置', duration: '每帧时长', loop: '循环播放', loopOn: '无限', loopOff: '一次',
    size: '输出尺寸', width: '宽度', height: '高度', fit: '适配', fitContain: '包含（黑边）', fitCover: '填充（裁剪）',
    bg: '背景颜色', quality: '质量', dither: '抖动 (dither)',
    preview: '预览', play: '播放', pause: '暂停', frameLabel: (n) => `第 ${n} 帧`,
    perFrame: '此帧时长 (ms) — 留空 = 全局', perFramePh: '全局', ms: 'ms',
    count: (n) => `${n} 帧`, loading: '准备中…',
  },
  tr: {
    title: 'Hareketli GIF', subtitle: 'Oluşturucu', close: 'Kapat', export: 'GIF’i dışa aktar', exporting: 'Kodlanıyor…',
    privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', error: 'Bu GIF oluşturulamadı.',
    frames: 'Kareler', addImages: 'Görsel ekle', del: 'Sil', dragHint: 'Yeniden sıralamak için sürükleyin.',
    empty: 'Hareketli bir GIF oluşturmak için en az iki görsel ekleyin.',
    settings: 'Ayarlar', duration: 'Kare süresi', loop: 'Döngüde oynat', loopOn: 'Sonsuz', loopOff: 'Bir kez',
    size: 'Çıktı boyutu', width: 'Genişlik', height: 'Yükseklik', fit: 'Sığdırma', fitContain: 'Sığdır (kenarlık)', fitCover: 'Doldur (kırp)',
    bg: 'Arka plan rengi', quality: 'Kalite', dither: 'Karıştırma (dither)',
    preview: 'Önizleme', play: 'Oynat', pause: 'Duraklat', frameLabel: (n) => `Kare ${n}`,
    perFrame: 'Bu karenin süresi (ms) — boş = genel', perFramePh: 'genel', ms: 'ms',
    count: (n) => `${n} kare`, loading: 'Hazırlanıyor…',
  },
};

// Charge la lib gifenc auto-hébergée une seule fois (import dynamique, pas de CDN).
let gifLibPromise = null;
function loadGifLib() {
  if (!gifLibPromise) gifLibPromise = import('/vendor/gif/gifenc.esm.min.js');
  return gifLibPromise;
}

// Filtre les fichiers image valides d'une liste (type MIME ou extension connue).
const isImageFile = (f) => f && (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name || ''));

// Génère une petite vignette data URL (autonome, ne dépend pas d'un object URL révoqué)
// à partir d'une image déjà décodée. Utilisée pour les <img> de la bande de vignettes.
function makeThumb(im) {
  const MAX = 160;
  const w = im.naturalWidth || 1, h = im.naturalHeight || 1;
  const longest = Math.max(w, h);
  const r = longest > MAX ? MAX / longest : 1;
  const cw = Math.max(1, Math.round(w * r)), ch = Math.max(1, Math.round(h * r));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  ctx.drawImage(im, 0, 0, cw, ch);
  try { return c.toDataURL('image/png'); } catch { return ''; }
}

// Charge un File image en HTMLImageElement (décodé), via object URL.
// Renvoie { im, thumb } : `im` reste valide pour le canvas de prévisualisation/export,
// `thumb` est une data URL autonome pour le <img> de la vignette (l'object URL est révoqué).
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      let thumb = '';
      try { thumb = makeThumb(im); } catch { thumb = ''; }
      URL.revokeObjectURL(url);
      resolve({ im, thumb });
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    im.src = url;
  });
}

export async function mountGif(files, opts = {}) {
  const T = Object.assign({}, STR_FR, GIF_I18N[opts.locale] || {});

  const root = elx('div', 'ed-root gf-root'); if (opts.rtl) root.dir = 'rtl';
  const field = (label, inner, extraCls) => `<label class="ov-field${extraCls ? ' ' + extraCls : ''}"><span>${label}</span>${inner}</label>`;
  root.innerHTML = `
    <header class="ed-bar">
      <div class="ed-bar-l">
        <button class="ed-btn ed-close" title="${T.close}">${IC.close}</button>
        <span class="ed-title"><strong>${T.title}</strong><span class="ed-sub">${T.subtitle}</span></span>
      </div>
      <div class="ed-bar-r">
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save gf-export" title="${T.export}">${IC.save}<span>${T.export}</span></button>
      </div>
    </header>
    <div class="ed-body gf-body">
      <aside class="ov-panel gf-panel">
        <div class="gf-section gf-framesec">
          <div class="gf-framehead">
            <span class="qr-legend">${T.frames} · <span class="gf-count">…</span></span>
            <button class="gf-addbtn" type="button" data-add>${IC.add}<span>${T.addImages}</span></button>
          </div>
          <p class="gf-draghint">${T.dragHint}</p>
          <div class="gf-strip" data-strip></div>
          <input type="file" accept="image/*" class="gf-file-input" multiple hidden />
        </div>
        <div class="gf-section">
          <span class="qr-legend">${T.settings}</span>
          ${field(T.duration + ' : <span data-rv="delay">500</span> ' + T.ms, `<input class="ov-in" data-s="delay" type="range" min="20" max="3000" step="10" value="500"/>`)}
          <label class="ov-check"><input type="checkbox" data-s="loop" checked/> ${T.loop} <span class="gf-loopstate" data-loopstate>(${T.loopOn})</span></label>
          ${field(T.quality + ' : <span data-rv="quality">10</span>', `<input class="ov-in" data-s="quality" type="range" min="1" max="30" step="1" value="10"/>`)}
          <label class="ov-check"><input type="checkbox" data-s="dither"/> ${T.dither}</label>
        </div>
        <div class="gf-section">
          <span class="qr-legend">${T.size}</span>
          <div class="qr-grid2">
            ${field(T.width, `<input class="ov-in" data-s="width" type="number" min="1" max="2000" step="1"/>`)}
            ${field(T.height, `<input class="ov-in" data-s="height" type="number" min="1" max="2000" step="1"/>`)}
          </div>
          ${field(T.fit, `<select class="ov-in" data-s="fit">
            <option value="contain" selected>${T.fitContain}</option>
            <option value="cover">${T.fitCover}</option>
          </select>`)}
          ${field(T.bg, `<input class="ov-in ov-color" data-s="bg" type="color" value="#ffffff"/>`)}
        </div>
      </aside>
      <main class="ed-stage gf-stage">
        <div class="gf-preview">
          <canvas class="gf-cv"></canvas>
          <p class="gf-empty" data-empty hidden>${T.empty}</p>
        </div>
        <div class="gf-playbar">
          <button class="gf-playbtn" type="button" data-play title="${T.pause}">${IC.pause}<span data-playlabel>${T.pause}</span></button>
          <span class="gf-frameinfo" data-frameinfo></span>
        </div>
      </main>
    </div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const $ = (s) => root.querySelector(s);
  const stripEl = $('[data-strip]'), cv = $('.gf-cv'), emptyEl = $('[data-empty]'), loadingEl = $('.ed-loading');
  const fileInput = $('.gf-file-input'), exportBtn = $('.gf-export'), countEl = $('.gf-count');
  const playBtn = $('[data-play]'), playLabel = $('[data-playlabel]'), frameInfo = $('[data-frameinfo]');
  const cvctx = cv.getContext('2d');

  // État
  // frames: { id, im (HTMLImageElement), name, delay (ms|null = global) }
  const state = {
    frames: [],
    delay: 500, loop: true, quality: 10, dither: false,
    width: 0, height: 0, fit: 'contain', bg: '#ffffff',
    sizeTouched: false, // true dès que l'utilisateur modifie largeur/hauteur
  };
  let UID = 0;
  let playing = true, rafId = 0, playIndex = 0, lastTs = 0, acc = 0;

  function destroy() {
    playing = false; if (rafId) cancelAnimationFrame(rafId);
    document.body.style.overflow = prevOv; root.remove();
    window.removeEventListener('keydown', onKey);
  }
  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if ((tag === 'input' || tag === 'textarea' || tag === 'select') && e.key !== 'Escape') return;
    if (e.key === 'Escape') destroy();
  }
  window.addEventListener('keydown', onKey);
  $('.ed-close').onclick = destroy;

  const effDelay = (f) => (f.delay != null && f.delay > 0 ? f.delay : state.delay);

  // Largeur/hauteur par défaut = taille de la 1re image, plafonnée à MAX_SIDE (côté le plus long).
  function defaultSize() {
    const f = state.frames[0];
    if (!f) return { w: 0, h: 0 };
    let w = f.im.naturalWidth, h = f.im.naturalHeight;
    const longest = Math.max(w, h);
    if (longest > MAX_SIDE) { const r = MAX_SIDE / longest; w = Math.round(w * r); h = Math.round(h * r); }
    return { w: Math.max(1, w), h: Math.max(1, h) };
  }
  function syncSizeInputs() {
    $('[data-s="width"]').value = state.width || '';
    $('[data-s="height"]').value = state.height || '';
  }
  // (Re)calcule la taille par défaut tant que l'utilisateur n'y a pas touché.
  function ensureSize() {
    if (!state.sizeTouched) { const d = defaultSize(); state.width = d.w; state.height = d.h; syncSizeInputs(); }
  }

  // ── Bande de vignettes (réordonnable au pointeur — souris + tactile, helper partagé sortable.js) ──
  function renderStrip() {
    stripEl.innerHTML = '';
    state.frames.forEach((f, i) => stripEl.appendChild(makeCard(f, i)));
    countEl.textContent = String(state.frames.length);
    exportBtn.disabled = state.frames.length < 1;
    const enough = state.frames.length >= 1;
    emptyEl.hidden = enough;
    cv.style.display = enough ? 'block' : 'none';
  }
  // Déplace une image de l'index `from` vers `to` (mêmes sémantiques que l'ancien drop HTML5).
  function reorder(from, to) { const [m] = state.frames.splice(from, 1); state.frames.splice(to, 0, m); renderStrip(); restartPreview(); }
  function makeCard(f, i) {
    const card = elx('div', 'gf-card'); card.dataset.i = String(i);
    card.innerHTML = `
      <div class="gf-card-top">
        <span class="gf-card-n">${i + 1}</span>
        <button class="gf-card-del" type="button" data-del title="${T.del}">${IC.trash}</button>
      </div>
      <div class="gf-thumb"><img draggable="false" alt="${T.frameLabel(i + 1)}"/></div>
      <input class="gf-perframe" type="number" min="20" max="10000" step="10" value="${f.delay != null ? f.delay : ''}" placeholder="${T.perFramePh}" title="${T.perFrame}"/>`;
    // Utilise la vignette data URL autonome (f.thumb) : f.im.src pointe sur un object URL déjà révoqué.
    const img = card.querySelector('img'); img.src = f.thumb || (f.im && f.im.src) || '';
    card.querySelector('[data-del]').onclick = (e) => {
      e.stopPropagation();
      const idx = state.frames.indexOf(f); if (idx >= 0) state.frames.splice(idx, 1);
      ensureSize(); renderStrip(); restartPreview();
    };
    const pf = card.querySelector('.gf-perframe');
    pf.onclick = (e) => e.stopPropagation();
    pf.onchange = () => {
      const v = parseInt(pf.value, 10);
      f.delay = Number.isFinite(v) && v >= 20 ? v : null;
      if (f.delay == null) pf.value = '';
    };
    // Réordonnancement au pointeur ; un tap sur le bouton supprimer ou le champ « durée » est ignoré.
    makeSortable(card, i, {
      cardSelector: '.gf-card', draggingCls: 'gf-dragging', overCls: 'gf-over', container: stripEl,
      isIgnored: (target) => !!(target.closest && (target.closest('[data-del]') || target.closest('.gf-perframe'))),
      onReorder: reorder,
    });
    return card;
  }

  // Ajoute des fichiers à la fin de la bande (charge les images en parallèle, garde l'ordre).
  async function addFiles(list) {
    const imgs = Array.from(list).filter(isImageFile);
    if (!imgs.length) return;
    const loaded = await Promise.all(imgs.map(async (file) => {
      try { const { im, thumb } = await loadImage(file); return { id: 'f' + (++UID), im, thumb, name: file.name || 'image', delay: null }; }
      catch { return null; }
    }));
    loaded.filter(Boolean).forEach((fr) => state.frames.push(fr));
    ensureSize(); renderStrip(); restartPreview();
  }

  $('[data-add]').onclick = () => fileInput.click();
  fileInput.onchange = () => { addFiles(fileInput.files); fileInput.value = ''; };

  // ── Dessin d'une image dans un canvas cible à la taille de sortie (contain/cover, fond rempli) ──
  function drawFrameTo(ctx, W, H, im) {
    ctx.save();
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, W, H);
    const iw = im.naturalWidth, ih = im.naturalHeight;
    if (iw && ih) {
      const scale = state.fit === 'cover' ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih);
      const dw = iw * scale, dh = ih * scale;
      const dx = (W - dw) / 2, dy = (H - dh) / 2;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  // ── Aperçu animé (requestAnimationFrame honorant la durée par image) ──
  function sizeCanvasForPreview() {
    const W = state.width || 1, H = state.height || 1;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  }
  function drawPreviewFrame(i) {
    sizeCanvasForPreview();
    const f = state.frames[i]; if (!f) return;
    drawFrameTo(cvctx, cv.width, cv.height, f.im);
    frameInfo.textContent = `${T.frameLabel(i + 1)} · ${effDelay(f)} ${T.ms}`;
  }
  function loop(ts) {
    if (!playing) return;
    if (!state.frames.length) { rafId = requestAnimationFrame(loop); return; }
    if (!lastTs) lastTs = ts;
    const dt = ts - lastTs; lastTs = ts; acc += dt;
    const cur = state.frames[playIndex % state.frames.length];
    const d = effDelay(cur);
    if (acc >= d) {
      acc = acc % d;
      playIndex = (playIndex + 1) % state.frames.length;
      drawPreviewFrame(playIndex);
    }
    rafId = requestAnimationFrame(loop);
  }
  function startPreview() {
    if (rafId) cancelAnimationFrame(rafId);
    lastTs = 0; acc = 0;
    if (state.frames.length) drawPreviewFrame(playIndex % state.frames.length);
    if (playing) rafId = requestAnimationFrame(loop);
  }
  function restartPreview() { playIndex = 0; startPreview(); }
  function setPlaying(p) {
    playing = p;
    playBtn.innerHTML = (p ? IC.pause : IC.play) + `<span data-playlabel>${p ? T.pause : T.play}</span>`;
    playBtn.title = p ? T.pause : T.play;
    if (p) { lastTs = 0; rafId = requestAnimationFrame(loop); } else if (rafId) cancelAnimationFrame(rafId);
  }
  playBtn.onclick = () => setPlaying(!playing);

  // ── Contrôles (délégation sur le panneau) ──
  $('.gf-panel').addEventListener('input', (e) => {
    const el = e.target.closest('[data-s]'); if (!el) return;
    const k = el.dataset.s;
    if (el.type === 'range') {
      const v = parseInt(el.value, 10); state[k] = v;
      const rv = root.querySelector(`[data-rv="${k}"]`); if (rv) rv.textContent = v;
      if (k === 'delay') { /* l'aperçu lira la nouvelle durée au prochain cycle */ }
    } else if (el.type === 'checkbox') {
      state[k] = el.checked;
      if (k === 'loop') { const ls = $('[data-loopstate]'); if (ls) ls.textContent = '(' + (el.checked ? T.loopOn : T.loopOff) + ')'; }
    } else if (el.type === 'number') {
      const v = parseInt(el.value, 10);
      state.sizeTouched = true;
      state[k] = Number.isFinite(v) && v > 0 ? clamp(v, 1, 2000) : 0;
      restartPreview();
    } else if (el.type === 'color') {
      state[k] = el.value; if (state.frames.length) drawPreviewFrame(playIndex % state.frames.length);
    }
  });
  $('.gf-panel').addEventListener('change', (e) => {
    const el = e.target.closest('[data-s]'); if (!el) return;
    if (el.tagName === 'SELECT') { state[el.dataset.s] = el.value; if (state.frames.length) drawPreviewFrame(playIndex % state.frames.length); }
  });

  // ── Export : encode un GIF animé côté client (gifenc) ──
  let exporting = false;
  exportBtn.onclick = async () => {
    if (exporting || exportBtn.disabled || !state.frames.length) return;
    exporting = true; exportBtn.disabled = true;
    const span = exportBtn.querySelector('span'); const prevLabel = span ? span.textContent : '';
    if (span) span.textContent = T.exporting;
    try {
      const { GIFEncoder, quantize, applyPalette } = await loadGifLib();
      const W = Math.max(1, state.width || defaultSize().w), H = Math.max(1, state.height || defaultSize().h);
      // Canvas hors écran à la taille de sortie.
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const octx = off.getContext('2d', { willReadFrequently: true });
      const gif = GIFEncoder();
      const fmt = state.dither ? 'rgb565' : 'rgb444';
      for (const f of state.frames) {
        drawFrameTo(octx, W, H, f.im);
        const { data } = octx.getImageData(0, 0, W, H);
        const palette = quantize(data, 256, { format: fmt });
        const index = applyPalette(data, palette, fmt);
        gif.writeFrame(index, W, H, {
          palette,
          delay: effDelay(f),               // ms (gifenc convertit en centisecondes)
          repeat: state.loop ? 0 : -1,      // 0 = boucle infinie ; -1 = pas de boucle (lecture unique)
          dispose: -1,
          first: f === state.frames[0],
          dither: state.dither,
        });
      }
      gif.finish();
      const bytes = gif.bytes();
      const blob = new Blob([bytes], { type: 'image/gif' });
      const url = URL.createObjectURL(blob);
      const a = elx('a'); a.href = url; a.download = 'anime.gif';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      console.error('gif export', e); alert(T.error);
    } finally {
      exporting = false; exportBtn.disabled = state.frames.length < 1;
      if (span) span.textContent = prevLabel || T.export;
    }
  };

  // ── Démarrage : charge les fichiers initiaux, premier rendu ──
  try {
    await addFiles(Array.isArray(files) ? files : (files ? Array.from(files) : []));
  } catch (e) { /* addFiles avale déjà les erreurs par image */ }
  loadGifLib().catch(() => {}); // préchauffe la lib en arrière-plan
  renderStrip();
  loadingEl.remove();
  restartPreview();
  return { destroy };
}
