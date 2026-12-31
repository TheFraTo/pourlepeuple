/** Échappe le texte destiné à un attribut/nœud SVG (anti-injection). */
export function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c] as string));
}

/** Valide une couleur (#hex ou mot-clé) sinon renvoie le fallback. */
export function safeColor(c: string | undefined, fallback: string): string {
  if (!c) return fallback;
  return /^#[0-9a-fA-F]{3,8}$/.test(c) || /^[a-zA-Z]{1,20}$/.test(c) ? c : fallback;
}
