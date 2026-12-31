/**
 * Comparateur visuel de deux PDF — chargé à la demande. 100 % navigateur (rien n'est envoyé).
 * Éditeur dédié de l'outil `pdf-compare`. Rend les deux documents page par page avec PDF.js,
 * CÔTE À CÔTE (A = original à gauche, B = modifié à droite), avec navigation de page et zoom/fit
 * synchronisés. Pour chaque paire de pages, A et B sont rendus sur des canvas à la MÊME échelle ;
 * un diff pixel à pixel (comparaison d'ImageData, avec un petit seuil pour tolérer le bruit
 * d'anticrénelage) repère les zones modifiées, regroupées en boîtes englobantes (clustering par
 * grille) et superposées en rouge translucide sur la page B. Bascule afficher/masquer le diff.
 * Les pages présentes dans un seul document sont clairement signalées (« page absente »).
 * C'est un visualiseur : aucun export. Réutilise le chrome `.ed-root`/`.ed-bar`/`.ed-stage` d'editor.js.
 */
import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';

const DPR = Math.min(window.devicePixelRatio || 1, 2);
// Seuil de différence par composante (0-255) pour tolérer le bruit d'anticrénelage.
const DIFF_THRESHOLD = 28;
// Taille (en pixels du canvas de diff) d'une cellule de la grille de clustering.
const CELL = 12;
// Échelle interne FIXE pour le calcul du diff (indépendante du zoom d'affichage) → stable et rapide.
const DIFF_SCALE = 1.5;

const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20), minus: svg('<path d="M5 12h14"/>', 20), plus: svg('<path d="M12 5v14M5 12h14"/>', 20),
  fit: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 20), prev: svg('<path d="M15 18l-6-6 6-6"/>', 20), next: svg('<path d="M9 6l6 6-6 6"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
  diff: svg('<path d="M12 3v18M3 8h7M3 16h7M14 8h7M14 16h7"/>', 16),
};

// ── i18n autonome (fr par défaut + en/es/ar/zh/tr) — chrome + labels du comparateur ──
const STR_FR = {
  title: 'Comparer deux PDF', subtitle: 'Différences côte à côte', close: 'Fermer',
  fit: 'Ajuster', zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière', prev: 'Page précédente', next: 'Page suivante',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement des PDF…', error: 'Impossible d’ouvrir un des PDF.',
  original: 'Original', modified: 'Modifié', differences: 'Différences', toggleDiff: 'Afficher / masquer les différences',
  missing: 'page absente', missingDesc: 'Cette page n’existe que dans un seul document.',
  computing: 'Analyse des différences…', identical: 'Aucune différence détectée sur cette page.',
};
const CMP_I18N = {
  en: {
    title: 'Compare two PDFs', subtitle: 'Differences side by side', close: 'Close',
    fit: 'Fit', zoomIn: 'Zoom in', zoomOut: 'Zoom out', prev: 'Previous page', next: 'Next page',
    privacy: '100% in your browser — nothing is uploaded', loading: 'Loading PDFs…', error: 'Could not open one of the PDFs.',
    original: 'Original', modified: 'Modified', differences: 'Differences', toggleDiff: 'Show / hide differences',
    missing: 'page missing', missingDesc: 'This page only exists in one document.',
    computing: 'Analyzing differences…', identical: 'No differences detected on this page.',
  },
  es: {
    title: 'Comparar dos PDF', subtitle: 'Diferencias lado a lado', close: 'Cerrar',
    fit: 'Ajustar', zoomIn: 'Acercar', zoomOut: 'Alejar', prev: 'Página anterior', next: 'Página siguiente',
    privacy: '100 % en tu navegador — no se envía nada', loading: 'Cargando los PDF…', error: 'No se pudo abrir uno de los PDF.',
    original: 'Original', modified: 'Modificado', differences: 'Diferencias', toggleDiff: 'Mostrar / ocultar las diferencias',
    missing: 'página ausente', missingDesc: 'Esta página solo existe en un documento.',
    computing: 'Analizando las diferencias…', identical: 'No se detectaron diferencias en esta página.',
  },
  ar: {
    title: 'مقارنة ملفي PDF', subtitle: 'الاختلافات جنبًا إلى جنب', close: 'إغلاق',
    fit: 'ملاءمة', zoomIn: 'تكبير', zoomOut: 'تصغير', prev: 'الصفحة السابقة', next: 'الصفحة التالية',
    privacy: '100% في متصفحك — لا يتم إرسال أي شيء', loading: 'جارٍ تحميل ملفات PDF…', error: 'تعذّر فتح أحد ملفي PDF.',
    original: 'الأصلي', modified: 'المعدّل', differences: 'الاختلافات', toggleDiff: 'إظهار / إخفاء الاختلافات',
    missing: 'صفحة غير موجودة', missingDesc: 'هذه الصفحة موجودة في مستند واحد فقط.',
    computing: 'تحليل الاختلافات…', identical: 'لم يُكتشف أي اختلاف في هذه الصفحة.',
  },
  zh: {
    title: '比较两个 PDF', subtitle: '并排显示差异', close: '关闭',
    fit: '适应', zoomIn: '放大', zoomOut: '缩小', prev: '上一页', next: '下一页',
    privacy: '100% 在您的浏览器中完成 — 不上传任何内容', loading: '正在加载 PDF…', error: '无法打开其中一个 PDF。',
    original: '原始', modified: '修改后', differences: '差异', toggleDiff: '显示 / 隐藏差异',
    missing: '缺少页面', missingDesc: '此页面仅存在于一个文档中。',
    computing: '正在分析差异…', identical: '此页面未检测到差异。',
  },
  tr: {
    title: 'İki PDF’i karşılaştır', subtitle: 'Farklar yan yana', close: 'Kapat',
    fit: 'Sığdır', zoomIn: 'Yakınlaştır', zoomOut: 'Uzaklaştır', prev: 'Önceki sayfa', next: 'Sonraki sayfa',
    privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', loading: 'PDF’ler yükleniyor…', error: 'PDF’lerden biri açılamadı.',
    original: 'Orijinal', modified: 'Değiştirilmiş', differences: 'Farklar', toggleDiff: 'Farkları göster / gizle',
    missing: 'sayfa yok', missingDesc: 'Bu sayfa yalnızca bir belgede var.',
    computing: 'Farklar analiz ediliyor…', identical: 'Bu sayfada fark algılanmadı.',
  },
};

export async function mountCompare(fileA, fileB, opts = {}) {
  const T = Object.assign({}, STR_FR, CMP_I18N[opts.locale] || {});
  const root = elx('div', 'ed-root cmp-root'); if (opts.rtl) root.dir = 'rtl';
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
        <label class="cmp-difftoggle" title="${T.toggleDiff}"><input type="checkbox" class="cmp-diff-cb" checked/> <span class="cmp-diff-ic">${IC.diff}</span><span>${T.differences}</span></label>
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
      </div>
    </header>
    <div class="ed-body cmp-body">
      <main class="ed-stage cmp-stage">
        <div class="cmp-pair">
          <div class="cmp-col cmp-col-a">
            <div class="cmp-col-head"><span class="cmp-badge cmp-badge-a">A</span><span>${T.original}</span></div>
            <div class="cmp-page-wrap cmp-wrap-a"></div>
          </div>
          <div class="cmp-col cmp-col-b">
            <div class="cmp-col-head"><span class="cmp-badge cmp-badge-b">B</span><span>${T.modified}</span></div>
            <div class="cmp-page-wrap cmp-wrap-b"></div>
          </div>
        </div>
      </main>
    </div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';

  const $ = (s) => root.querySelector(s);
  const wrapA = $('.cmp-wrap-a'), wrapB = $('.cmp-wrap-b'), zoomEl = $('.ed-zoom');
  const pageNumInput = $('.ed-pagenum'), pageCountEl = $('.ed-pagecount'), loadingEl = $('.ed-loading'), diffCb = $('.cmp-diff-cb');

  const state = { page: 1, scale: 1, fit: true, rendering: false, showDiff: true };
  // Cache des résultats de diff par page : { boxes:[{x,y,w,h}] en coords PDF-page-A, identical:bool }
  const diffCache = {};

  function destroy() {
    try { pdfA && pdfA.destroy(); } catch {}
    try { pdfB && pdfB.destroy(); } catch {}
    document.body.style.overflow = prevOv; root.remove();
    window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
  }

  // ── Chargement des deux documents ──
  let pdfA, pdfB;
  try {
    const [bufA, bufB] = await Promise.all([fileA.arrayBuffer(), fileB.arrayBuffer()]);
    [pdfA, pdfB] = await Promise.all([
      pdfjsLib.getDocument({ data: new Uint8Array(bufA) }).promise,
      pdfjsLib.getDocument({ data: new Uint8Array(bufB) }).promise,
    ]);
  } catch (e) {
    loadingEl.innerHTML = `<p class="ed-err">${T.error}</p><button class="ed-btn ed-close2">${T.close}</button>`;
    loadingEl.querySelector('.ed-close2').onclick = destroy; return { destroy };
  }
  const nPages = Math.max(pdfA.numPages, pdfB.numPages);
  pageCountEl.textContent = String(nPages);

  // Rend une page d'un document à une échelle donnée sur un canvas neuf. Renvoie null si la page n'existe pas.
  async function renderToCanvas(pdf, n, scale) {
    if (n > pdf.numPages) return null;
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale });
    const cv = elx('canvas');
    cv.width = Math.max(1, Math.floor(vp.width));
    cv.height = Math.max(1, Math.floor(vp.height));
    const ctx = cv.getContext('2d');
    // Fond blanc explicite : un PDF sans fond opaque produirait des pixels transparents → faux positifs de diff.
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return cv;
  }

  // ── Calcul du diff pixel à pixel pour la page courante (rend A et B à DIFF_SCALE, même taille) ──
  // Regroupe les pixels différents en boîtes via une grille de cellules CELL×CELL marquées « changées »,
  // puis fusionne les cellules adjacentes (flood-fill 4-connexe) en boîtes englobantes. Coords renvoyées
  // en unités de page PDF (échelle 1) de A, pour pouvoir les remettre à l'échelle d'affichage.
  async function computeDiff(n) {
    if (diffCache[n]) return diffCache[n];
    const inA = n <= pdfA.numPages, inB = n <= pdfB.numPages;
    if (!inA || !inB) { return (diffCache[n] = { boxes: [], identical: false, missing: true }); }
    const [ca, cb] = await Promise.all([renderToCanvas(pdfA, n, DIFF_SCALE), renderToCanvas(pdfB, n, DIFF_SCALE)]);
    if (!ca || !cb) return (diffCache[n] = { boxes: [], identical: false, missing: true });
    const w = Math.min(ca.width, cb.width), h = Math.min(ca.height, cb.height);
    const da = ca.getContext('2d').getImageData(0, 0, w, h).data;
    const db = cb.getContext('2d').getImageData(0, 0, w, h).data;
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
    const grid = new Uint8Array(cols * rows);
    let any = false;
    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4, gy = (y / CELL) | 0;
      for (let x = 0; x < w; x++) {
        const i = rowOff + x * 4;
        // Différence max sur R/G/B (alpha ignoré : fond blanc déjà appliqué).
        const dr = Math.abs(da[i] - db[i]), dg = Math.abs(da[i + 1] - db[i + 1]), dbl = Math.abs(da[i + 2] - db[i + 2]);
        if (dr > DIFF_THRESHOLD || dg > DIFF_THRESHOLD || dbl > DIFF_THRESHOLD) {
          grid[gy * cols + ((x / CELL) | 0)] = 1; any = true;
        }
      }
    }
    // Différence de taille de page (B plus haute/large que A, ou inverse) → marque les cellules en surplus.
    if (ca.width !== cb.width || ca.height !== cb.height) {
      for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
        const px = gx * CELL, py = gy * CELL;
        if (px >= Math.min(ca.width, cb.width) || py >= Math.min(ca.height, cb.height)) { grid[gy * cols + gx] = 1; any = true; }
      }
    }
    if (!any) return (diffCache[n] = { boxes: [], identical: true });
    // Flood-fill des cellules marquées → boîtes englobantes (en pixels canvas DIFF_SCALE).
    const seen = new Uint8Array(cols * rows), boxesPx = [];
    const stack = [];
    for (let s = 0; s < grid.length; s++) {
      if (!grid[s] || seen[s]) continue;
      let minc = cols, maxc = -1, minr = rows, maxr = -1;
      stack.length = 0; stack.push(s); seen[s] = 1;
      while (stack.length) {
        const c = stack.pop(); const cx = c % cols, cy = (c / cols) | 0;
        if (cx < minc) minc = cx; if (cx > maxc) maxc = cx; if (cy < minr) minr = cy; if (cy > maxr) maxr = cy;
        // Voisins 4-connexes (bornes : pas de wrap horizontal entre lignes).
        if (cx > 0 && grid[c - 1] && !seen[c - 1]) { seen[c - 1] = 1; stack.push(c - 1); }
        if (cx < cols - 1 && grid[c + 1] && !seen[c + 1]) { seen[c + 1] = 1; stack.push(c + 1); }
        if (cy > 0 && grid[c - cols] && !seen[c - cols]) { seen[c - cols] = 1; stack.push(c - cols); }
        if (cy < rows - 1 && grid[c + cols] && !seen[c + cols]) { seen[c + cols] = 1; stack.push(c + cols); }
      }
      boxesPx.push({ x: minc * CELL, y: minr * CELL, w: (maxc - minc + 1) * CELL, h: (maxr - minr + 1) * CELL });
    }
    // Convertit en coordonnées de page PDF (échelle 1) en divisant par DIFF_SCALE, avec une petite marge.
    const boxes = boxesPx.map((b) => ({
      x: Math.max(0, (b.x - 2) / DIFF_SCALE), y: Math.max(0, (b.y - 2) / DIFF_SCALE),
      w: (b.w + 4) / DIFF_SCALE, h: (b.h + 4) / DIFF_SCALE,
    }));
    return (diffCache[n] = { boxes, identical: false });
  }

  // ── Rendu d'une colonne (A ou B) à l'échelle d'affichage state.scale ──
  // Renvoie la largeur de page (échelle 1) pour le calcul du fit, ou 0 si absente.
  async function renderColumn(pdf, n, wrap, baseWidthRef) {
    wrap.innerHTML = '';
    if (n > pdf.numPages) {
      const miss = elx('div', 'cmp-missing', `<div class="cmp-missing-ic">${IC.lock}</div><p class="cmp-missing-t">${T.missing}</p><p class="cmp-missing-d">${T.missingDesc}</p>`);
      wrap.appendChild(miss);
      return 0;
    }
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    if (baseWidthRef) baseWidthRef.w = base.width;
    const vp = page.getViewport({ scale: state.scale });
    const pageDiv = elx('div', 'cmp-page');
    pageDiv.style.width = `${Math.floor(vp.width)}px`;
    pageDiv.style.height = `${Math.floor(vp.height)}px`;
    const cv = elx('canvas', 'cmp-cv');
    cv.width = Math.floor(vp.width * DPR); cv.height = Math.floor(vp.height * DPR);
    cv.style.width = `${Math.floor(vp.width)}px`; cv.style.height = `${Math.floor(vp.height)}px`;
    const ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, vp.width, vp.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    pageDiv.appendChild(cv);
    const overlay = elx('div', 'cmp-overlay'); pageDiv.appendChild(overlay);
    wrap.appendChild(pageDiv);
    return base.width;
  }

  // Dessine les boîtes de diff (en coords page échelle 1) sur l'overlay de la colonne B, à l'échelle courante.
  function paintDiff(n) {
    const overlay = wrapB.querySelector('.cmp-overlay'); if (!overlay) return;
    overlay.innerHTML = '';
    const res = diffCache[n]; if (!res || res.missing) return;
    overlay.style.display = state.showDiff ? '' : 'none';
    if (!state.showDiff) return;
    const sc = state.scale;
    for (const b of res.boxes) {
      const box = elx('div', 'cmp-diffbox');
      box.style.left = (b.x * sc) + 'px'; box.style.top = (b.y * sc) + 'px';
      box.style.width = (b.w * sc) + 'px'; box.style.height = (b.h * sc) + 'px';
      overlay.appendChild(box);
    }
  }

  // ── Rendu complet de la page courante (A + B + diff) ──
  async function renderPage() {
    if (state.rendering) return; state.rendering = true;
    try {
      const refA = { w: 0 };
      // Un rejet dans l'une des colonnes (Promise.all) atteint bien le catch ci-dessous,
      // puis le finally réinitialise state.rendering (sinon le visualiseur se verrouille).
      await Promise.all([renderColumn(pdfA, state.page, wrapA, refA), renderColumn(pdfB, state.page, wrapB, null)]);
      zoomEl.textContent = `${Math.round(state.scale * 100)}%`;
      pageNumInput.value = String(state.page);
    } catch (e) {
      console.error('renderPage', e);
      return;
    } finally {
      // Toujours réinitialiser : sinon un échec de rendu verrouille définitivement le visualiseur.
      // (Réinitialisé ici, avant le calcul du diff, pour conserver la sémantique d'origine :
      //  le diff s'exécute en tâche de fond sans bloquer un nouveau rendu.)
      state.rendering = false;
    }
    // Diff en tâche de fond (asynchrone) : marque "analyse en cours" tant qu'il n'est pas en cache.
    const n = state.page;
    try {
      if (!diffCache[n]) {
        const overlay = wrapB.querySelector('.cmp-overlay');
        if (overlay && state.showDiff) overlay.innerHTML = `<div class="cmp-analyzing">${T.computing}</div>`;
        await computeDiff(n);
      }
      if (n === state.page) paintDiff(n);
    } catch (e) {
      console.error('computeDiff', e);
    }
  }

  // ── Navigation / zoom (synchronisés sur les deux colonnes) ──
  async function goTo(n) { n = Math.max(1, Math.min(nPages, n | 0)); if (n === state.page && wrapA.firstChild) return; state.page = n; await renderPage(); }
  async function setScale(s, keepFit = false) { state.scale = Math.max(0.2, Math.min(5, s)); if (!keepFit) state.fit = false; await renderPage(); }
  async function fitWidth() {
    // Ajuste pour que les DEUX colonnes tiennent côte à côte. Base sur la page A (sinon B) à l'échelle 1.
    let baseW = 0;
    try { if (state.page <= pdfA.numPages) baseW = (await pdfA.getPage(state.page)).getViewport({ scale: 1 }).width; } catch {}
    if (!baseW) { try { if (state.page <= pdfB.numPages) baseW = (await pdfB.getPage(state.page)).getViewport({ scale: 1 }).width; } catch {} }
    if (!baseW) { state.rendering = false; await renderPage(); return; }
    const st = $('.cmp-stage');
    // Sur mobile (<=760px) les colonnes sont EMPILÉES (.cmp-pair{flex-direction:column}) → chaque page
    // dispose de TOUTE la largeur de la scène. Sinon (desktop) elles sont côte à côte → /2 (moins le gap).
    const stacked = window.matchMedia('(max-width:760px)').matches;
    const avail = stacked ? (st.clientWidth - 28) : (st.clientWidth - 72 - 28) / 2;
    state.fit = true;
    await setScale(Math.max(0.2, Math.min(2.2, avail / baseW)), true);
  }

  // ── Évènements ──
  $('.ed-close').onclick = destroy;
  $('.ed-bar-c').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    ({ prev: () => goTo(state.page - 1), next: () => goTo(state.page + 1), zin: () => setScale(state.scale * 1.2), zout: () => setScale(state.scale / 1.2), fit: fitWidth }[b.dataset.act] || (() => {}))();
  });
  pageNumInput.addEventListener('change', () => goTo(parseInt(pageNumInput.value, 10) || 1));
  diffCb.addEventListener('change', () => { state.showDiff = diffCb.checked; paintDiff(state.page); });
  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === 'Escape') destroy();
    else if (e.key === 'ArrowRight') goTo(state.page + 1);
    else if (e.key === 'ArrowLeft') goTo(state.page - 1);
    else if (e.key === 'd' || e.key === 'D') { diffCb.checked = !diffCb.checked; state.showDiff = diffCb.checked; paintDiff(state.page); }
  }
  let rT; function onResize() { clearTimeout(rT); rT = setTimeout(() => { if (state.fit) fitWidth(); }, 150); }
  window.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
  $('.cmp-stage').addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setScale(state.scale * (e.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });

  await fitWidth(); loadingEl.remove();
  return { destroy };
}
