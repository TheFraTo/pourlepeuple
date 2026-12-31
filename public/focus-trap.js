// Piège de focus partagé pour les modales (accessibilité — Lot E).
// trapFocus(container, { onEscape, initialFocus }) → release()
// RTL-agnostique : on suit l'ordre du DOM (on n'inverse PAS Tab pour l'arabe).
const SEL = 'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])';

function focusable(container) {
  return Array.prototype.filter.call(container.querySelectorAll(SEL), (el) =>
    !el.disabled && !el.hasAttribute('disabled') && !el.hasAttribute('hidden') && el.offsetParent !== null);
}

export function trapFocus(container, { onEscape, initialFocus } = {}) {
  const trigger = document.activeElement;
  const target = initialFocus || focusable(container)[0];
  if (target) target.focus();

  function onKey(e) {
    if (e.key === 'Escape') { if (onEscape) { e.preventDefault(); onEscape(); } return; }
    if (e.key !== 'Tab') return;
    const items = focusable(container);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); e.stopPropagation(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); e.stopPropagation(); first.focus(); }
  }
  container.addEventListener('keydown', onKey);

  return function release() {
    container.removeEventListener('keydown', onKey);
    if (trigger && typeof trigger.focus === 'function') trigger.focus();
    else document.body.focus();
  };
}
