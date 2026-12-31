/**
 * Réordonnancement par GLISSER au POINTEUR (Lot 3) — partagé par pages.js (pages PDF) et gif.js (images GIF).
 *
 * Remplace le drag-and-drop HTML5 natif (qui ne se déclenche PAS au toucher) par des évènements pointeur
 * (pointerdown → pointermove → pointerup). Fonctionne à l'identique souris (desktop) ET doigt (tactile).
 *
 * Principe : on rend une carte « réordonnable ». Au pointerdown sur la carte (mais PAS sur un bouton d'action),
 * on attend un petit seuil de mouvement, puis on démarre le glissé : la carte source reçoit la classe `draggingCls`,
 * on suit le pointeur et on teste la carte sous le doigt via document.elementFromPoint() ; cette carte cible reçoit
 * `overCls`. Au relâchement, on déplace l'élément du tableau de la position source vers la cible (onReorder) puis on
 * laisse l'appelant re-rendre. La capture de pointeur garde le suivi même quand le doigt sort de la carte.
 */

const THRESHOLD = 6; // px de mouvement avant de considérer que c'est un glissé (et non un tap)

/**
 * Rend une carte réordonnable au pointeur.
 * @param {HTMLElement} card       l'élément carte
 * @param {number}      index      l'index courant de la carte dans la liste
 * @param {object}      o          options
 * @param {string}      o.cardSelector  sélecteur CSS d'une carte (ex. '.pm-card')
 * @param {string}      o.draggingCls   classe ajoutée à la carte source pendant le glissé (ex. 'pm-dragging')
 * @param {string}      o.overCls       classe ajoutée à la carte survolée (ex. 'pm-over')
 * @param {HTMLElement} o.container     le conteneur des cartes (pour nettoyer les classes overCls)
 * @param {(from:number,to:number)=>void} o.onReorder  appelé au drop avec les index source/cible
 * @param {(el:EventTarget)=>boolean} [o.isIgnored]  renvoie true si la cible du pointerdown doit être ignorée
 *                                                   (boutons d'action, champs, etc.) → pas de glissé
 */
export function makeSortable(card, index, o) {
  card.addEventListener('pointerdown', (e) => {
    if (e.button) return;                                   // souris : bouton gauche uniquement
    if (o.isIgnored && o.isIgnored(e.target)) return;       // boutons supprimer/pivoter, champs : laisser passer (tap)

    const startX = e.clientX, startY = e.clientY, pid = e.pointerId;
    let dragging = false, lastOver = null;

    const clearOver = () => { o.container.querySelectorAll('.' + o.overCls).forEach((c) => c.classList.remove(o.overCls)); lastOver = null; };

    const begin = () => {
      dragging = true;
      card.classList.add(o.draggingCls);
      try { card.setPointerCapture(pid); } catch {}        // garde les pointermove même si le doigt sort de la carte
    };

    const targetUnder = (x, y) => {
      // Pendant le glissé, la carte source est sous le pointeur ; on l'ignore et on cherche une AUTRE carte.
      const prev = card.style.pointerEvents; card.style.pointerEvents = 'none';
      let el = document.elementFromPoint(x, y);
      card.style.pointerEvents = prev;
      const t = el && el.closest ? el.closest(o.cardSelector) : null;
      return t && t !== card && o.container.contains(t) ? t : null;
    };

    const onMove = (ev) => {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) < THRESHOLD && Math.abs(ev.clientY - startY) < THRESHOLD) return;
        begin();
      }
      const t = targetUnder(ev.clientX, ev.clientY);
      if (t !== lastOver) { clearOver(); if (t) { t.classList.add(o.overCls); lastOver = t; } }
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try { card.releasePointerCapture(pid); } catch {}
      if (!dragging) return;                                 // simple tap : rien à réordonner
      const t = targetUnder(ev.clientX, ev.clientY);
      card.classList.remove(o.draggingCls);
      clearOver();
      if (t) {
        const to = parseInt(t.dataset.i, 10);
        if (Number.isFinite(to) && to !== index) o.onReorder(index, to);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });
}
