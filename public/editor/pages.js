/**
 * Gestionnaire de pages PDF (A1) — chargé à la demande. 100 % navigateur.
 * Grille de vignettes : glisser pour réordonner · pivoter / supprimer par page · export pdf-lib.
 */
import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
import { makeSortable } from '/editor/sortable.js';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
const DPR = Math.min(window.devicePixelRatio || 1, 2);

const STR_FR = {
  title: 'Organiser les pages', subtitle: 'Pages PDF', close: 'Fermer', save: 'Enregistrer',
  hint: 'Glissez une page pour la déplacer.', rotate: 'Pivoter', del: 'Supprimer', reset: 'Tout rétablir',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement du PDF…',
  error: 'Impossible d’ouvrir ce PDF.', empty: 'Toutes les pages ont été supprimées — rétablissez-en au moins une.',
  count: (n) => `${n} page${n > 1 ? 's' : ''}`,
};
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  rotate: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  trash: svg('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m1 0v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7"/>'),
  reset: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', 16),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
};
const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

export async function mountPages(file, opts = {}) {
  const T = Object.assign({}, STR_FR, opts.strings || {});
  const fileName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const root = elx('div', 'ed-root pm-root'); if (opts.rtl) root.dir = 'rtl';
  root.innerHTML = `
    <header class="ed-bar">
      <div class="ed-bar-l">
        <button class="ed-btn ed-close" title="${T.close}">${IC.close}</button>
        <span class="ed-title"><strong>${T.title}</strong><span class="ed-sub pm-count">…</span></span>
      </div>
      <div class="ed-bar-r">
        <button class="ed-btn pm-reset" title="${T.reset}">${IC.reset}<span>${T.reset}</span></button>
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save pm-save" title="${T.save}">${IC.save}<span>${T.save}</span></button>
      </div>
    </header>
    <div class="pm-hint">${T.hint}</div>
    <div class="pm-grid"></div>
    <div class="ed-loading"><div class="ed-spin"></div><p>${T.loading}</p></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const $ = (s) => root.querySelector(s);
  const grid = $('.pm-grid'), loadingEl = $('.ed-loading'), countEl = $('.pm-count'), saveBtn = $('.pm-save');

  function destroy() { document.body.style.overflow = prevOv; root.remove(); window.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') destroy(); }
  window.addEventListener('keydown', onKey);
  $('.ed-close').onclick = destroy;

  let srcBytes, pdf;
  try { const buf = await file.arrayBuffer(); srcBytes = new Uint8Array(buf); pdf = await pdfjsLib.getDocument({ data: srcBytes.slice() }).promise; }
  catch (e) { loadingEl.innerHTML = `<p class="ed-err">${T.error}</p><button class="ed-btn ed-close2">${T.close}</button>`; loadingEl.querySelector('.ed-close2').onclick = destroy; return { destroy }; }

  let pages = []; // ordre d'affichage : { src (index 0-based d'origine), rot }
  for (let i = 0; i < pdf.numPages; i++) pages.push({ src: i, rot: 0 });
  const thumbs = {}; // src -> {url,w,h}

  async function buildThumbs() {
    for (let i = 0; i < pdf.numPages; i++) {
      const page = await pdf.getPage(i + 1); const vp = page.getViewport({ scale: 1 });
      const tw = 158, v = page.getViewport({ scale: (tw / vp.width) * DPR });
      const c = elx('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      thumbs[i] = { url: c.toDataURL('image/png'), w: tw, h: Math.floor(v.height / DPR) };
    }
  }

  function renderGrid() {
    grid.innerHTML = '';
    if (!pages.length) { grid.appendChild(elx('p', 'pm-empty', T.empty)); }
    pages.forEach((pg, i) => grid.appendChild(makeCard(pg, i)));
    countEl.textContent = T.count(pages.length);
    saveBtn.disabled = !pages.length;
  }
  // Déplace une page de l'index `from` vers `to` (mêmes sémantiques que l'ancien drop HTML5 : splice puis insertion).
  function reorder(from, to) { const [m] = pages.splice(from, 1); pages.splice(to, 0, m); renderGrid(); }
  function makeCard(pg, i) {
    const card = elx('div', 'pm-card'); card.dataset.i = String(i); card.dataset.src = String(pg.src);
    const t = thumbs[pg.src];
    const landscape = pg.rot % 180 !== 0;
    const s = landscape ? Math.min(1, t.w / t.h) : 1; // tient dans la colonne une fois pivoté
    const boxH = landscape ? Math.round(t.w * s) : t.h;
    card.innerHTML = `
      <div class="pm-acts">
        <button class="pm-btn" data-act="rot" title="${T.rotate}">${IC.rotate}</button>
        <button class="pm-btn pm-del" data-act="del" title="${T.del}">${IC.trash}</button>
      </div>
      <div class="pm-thumb" style="height:${boxH}px">
        <img class="pm-img" src="${t.url}" style="width:${t.w}px;height:${t.h}px;transform:rotate(${pg.rot}deg) scale(${s})" draggable="false"/>
      </div>
      <div class="pm-num">${i + 1}</div>`;
    card.querySelector('[data-act="rot"]').onclick = (e) => { e.stopPropagation(); pg.rot = (pg.rot + 90) % 360; renderGrid(); };
    card.querySelector('[data-act="del"]').onclick = (e) => { e.stopPropagation(); pages.splice(i, 1); renderGrid(); };
    // Réordonnancement au pointeur (souris + tactile) ; un tap sur les boutons d'action (.pm-acts) est ignoré.
    makeSortable(card, i, {
      cardSelector: '.pm-card', draggingCls: 'pm-dragging', overCls: 'pm-over', container: grid,
      isIgnored: (target) => !!(target.closest && target.closest('.pm-acts')),
      onReorder: reorder,
    });
    return card;
  }

  $('.pm-reset').onclick = () => { pages = []; for (let i = 0; i < pdf.numPages; i++) pages.push({ src: i, rot: 0 }); renderGrid(); };

  let saving = false;
  saveBtn.onclick = async () => {
    if (saving || !pages.length) return; saving = true; saveBtn.disabled = true;
    try {
      const { PDFDocument, degrees } = await import('/vendor/pdf-lib/pdf-lib.esm.min.js');
      const src = await PDFDocument.load(srcBytes); const out = await PDFDocument.create();
      const copied = await out.copyPages(src, pages.map((p) => p.src));
      copied.forEach((pg, idx) => { const base = pg.getRotation().angle; pg.setRotation(degrees((((base + pages[idx].rot) % 360) + 360) % 360)); out.addPage(pg); });
      const bytes = await out.save();
      const blob = new Blob([bytes], { type: 'application/pdf' }); const url = URL.createObjectURL(blob);
      const a = elx('a'); a.href = url; a.download = fileName + '-organise.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { console.error('export pages', e); alert(T.error); }
    finally { saving = false; saveBtn.disabled = false; }
  };

  await buildThumbs(); renderGrid(); loadingEl.remove();
  return { destroy };
}
