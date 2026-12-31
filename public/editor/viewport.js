/**
 * Clavier virtuel mobile — partagé par les éditeurs qui contiennent des champs de saisie.
 *
 * PROBLÈME : `.ed-root` est en `position:fixed; inset:0`, donc dimensionnée sur le viewport de
 * MISE EN PAGE. Or l'ouverture du clavier sur iOS/Android ne réduit PAS ce viewport-là : elle
 * réduit le viewport VISUEL. Résultat, le bas de l'éditeur (jusqu'à ~40 % de la hauteur) passe
 * sous le clavier, et comme `document.body` est en `overflow:hidden` pendant l'édition, il
 * n'existe aucune échappatoire : le champ focalisé et les boutons de validation deviennent
 * inatteignables.
 *
 * SOLUTION : on aligne la racine sur `window.visualViewport` (hauteur ET décalage), et on expose
 * la hauteur du clavier dans la variable CSS `--kb` pour que les zones défilantes puissent se
 * réserver une marge basse et laisser le défilement automatique du navigateur faire son travail.
 *
 * Sans `visualViewport` (navigateurs anciens), on ne touche à rien : le comportement actuel est
 * conservé, jamais dégradé.
 */

/**
 * Aligne `root` sur le viewport visuel tant que l'éditeur est ouvert.
 * @param {HTMLElement} root  la racine `.ed-root` de l'éditeur
 * @returns {() => void} fonction de nettoyage à appeler dans destroy()
 */
export function bindVisualViewport(root) {
  const vv = window.visualViewport;
  if (!vv || !root) return () => {};

  let raf = 0;
  const apply = () => {
    raf = 0;
    // Hauteur du clavier = ce que le viewport visuel a perdu par rapport à la fenêtre.
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    root.style.height = vv.height + 'px';
    root.style.top = vv.offsetTop + 'px';
    root.style.setProperty('--kb', kb + 'px');
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(apply); };

  apply();
  vv.addEventListener('resize', schedule);
  vv.addEventListener('scroll', schedule);

  return () => {
    if (raf) cancelAnimationFrame(raf);
    vv.removeEventListener('resize', schedule);
    vv.removeEventListener('scroll', schedule);
    root.style.height = ''; root.style.top = ''; root.style.removeProperty('--kb');
  };
}

/**
 * Ramène dans la zone visible le champ qui vient de recevoir le focus.
 *
 * Le défilement automatique du navigateur ne remonte de façon fiable qu'UN seul ancêtre
 * défilable ; avec un conteneur `position:fixed` par-dessus, il ne fait souvent rien du tout.
 * On force donc explicitement la mise en vue, après un court délai laissant le clavier
 * s'ouvrir et `visualViewport` se stabiliser.
 *
 * @param {HTMLElement} root      la racine de l'éditeur
 * @param {string} selector       sélecteur des champs concernés
 * @returns {() => void} fonction de nettoyage
 */
export function keepFocusVisible(root, selector) {
  if (!root) return () => {};
  let t = 0;
  const onFocus = (e) => {
    const el = e.target && e.target.closest ? e.target.closest(selector) : null;
    if (!el) return;
    clearTimeout(t);
    t = setTimeout(() => {
      try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch { el.scrollIntoView(); }
    }, 300);
  };
  root.addEventListener('focusin', onFocus);
  return () => { clearTimeout(t); root.removeEventListener('focusin', onFocus); };
}
