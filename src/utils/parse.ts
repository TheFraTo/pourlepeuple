/** Lit une valeur depuis les champs multipart puis, à défaut, la query string. */
export function pick(
  fields: Record<string, string>,
  query: unknown,
  key: string,
): string | undefined {
  if (fields[key] !== undefined && fields[key] !== '') return fields[key];
  const q = query as Record<string, unknown> | undefined;
  const v = q?.[key];
  if (v === undefined || v === null || v === '') return undefined;
  return String(v);
}

/** Convertit en entier ou renvoie `undefined`. */
export function toInt(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number.parseInt(String(v), 10);
  return Number.isNaN(n) ? undefined : n;
}

/** Convertit en nombre flottant ou renvoie `undefined`. */
export function toFloat(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Convertit en entier borné, avec valeur par défaut. */
export function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = toInt(v);
  if (n === undefined) return def;
  return Math.min(max, Math.max(min, n));
}
