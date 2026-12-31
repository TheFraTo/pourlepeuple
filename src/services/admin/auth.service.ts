import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import ipaddr from 'ipaddr.js';
import { config } from '../../config/env.js';
import { verifyPassword } from '../../utils/password.js';
import { totpVerify } from '../../utils/totp.js';

/**
 * Cœur d'authentification du dashboard :
 *   - vérification identifiant + mot de passe (scrypt) + 2FA TOTP,
 *   - sessions signées en mémoire (TTL glissant),
 *   - anti-brute-force par IP (verrouillage temporaire),
 *   - géo-filtrage France (défense en profondeur).
 */

export const SESSION_COOKIE = 'pp_admin';

// --- Géo-filtrage ------------------------------------------------------------
function isPrivateOrLoopback(ip: string): boolean {
  try {
    const addr = ipaddr.process(ip); // gère l'IPv4-mapped IPv6
    const range = addr.range();
    return ['private', 'loopback', 'linkLocal', 'uniqueLocal', 'reserved', 'unspecified'].includes(range);
  } catch {
    return false;
  }
}

/**
 * Base géographique chargée à la PREMIÈRE recherche, jamais au démarrage.
 *
 * `geoip-lite` embarque ses tables d'adresses et les charge à l'import : mesuré, **105,4 Mo**
 * de résidence permanente. Or ce module ne sert qu'à filtrer les connexions au tableau de
 * bord — et il ne sert même pas du tout quand `ADMIN_ALLOWED_COUNTRIES` est vide, puisque
 * `isGeoAllowed` rend alors `true` sans jamais faire de recherche. Cent cinq mégaoctets pour
 * une fonctionnalité éventuellement désactivée, sur une petite machine.
 *
 * Chargement SYNCHRONE via `createRequire` — le module est en CommonJS, et le projet procède
 * déjà ainsi pour `jsqr`. Cela préserve la signature de ces deux fonctions : les rendre
 * asynchrones remonterait jusqu'aux gardes de route, pour gagner 35 ms une seule fois.
 */
type Geoip = { lookup: (ip: string) => { country: string } | null };
let geoipCache: Geoip | null = null;
function geoipLookup(ip: string): { country: string } | null {
  if (!geoipCache) {
    const mod = createRequire(import.meta.url)('geoip-lite') as Geoip & { default?: Geoip };
    geoipCache = mod.default ?? mod;
  }
  return geoipCache.lookup(ip);
}

/** Vrai si l'IP est autorisée géographiquement (ou si aucune restriction). */
export function isGeoAllowed(ip: string): boolean {
  if (config.admin.allowedCountries.length === 0) return true;
  if (isPrivateOrLoopback(ip)) return true; // accès local/interne (LAN, proxy)
  const geo = geoipLookup(ip);
  return geo ? config.admin.allowedCountries.includes(geo.country) : false; // pays inconnu → refus strict
}

/** Code pays détecté (ISO-2), ou null si IP privée/inconnue. Pour la journalisation sécurité. */
export function geoCountry(ip: string): string | null {
  if (isPrivateOrLoopback(ip)) return null;
  try {
    return geoipLookup(ip)?.country ?? null;
  } catch {
    return null;
  }
}

// --- Anti-brute-force --------------------------------------------------------
const attempts = new Map<string, { fails: number; lockedUntil: number }>();

export function loginLockState(ip: string): { locked: boolean; retryAfterSec: number } {
  const a = attempts.get(ip);
  if (a && a.lockedUntil > Date.now()) {
    return { locked: true, retryAfterSec: Math.ceil((a.lockedUntil - Date.now()) / 1000) };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordLoginFailure(ip: string): void {
  const a = attempts.get(ip) ?? { fails: 0, lockedUntil: 0 };
  a.fails += 1;
  if (a.fails >= config.admin.maxAttempts) {
    a.lockedUntil = Date.now() + config.admin.lockMs;
    a.fails = 0; // on repart à zéro après verrouillage
  }
  attempts.set(ip, a);
}

export function clearLoginFailures(ip: string): void {
  attempts.delete(ip);
}

// --- Vérification des identifiants -------------------------------------------
function safeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** Vérifie identifiant + mot de passe + code TOTP. Les trois doivent être valides. */
export async function verifyCredentials(user: string, password: string, token: string): Promise<boolean> {
  if (!config.admin.configured) return false;
  const userOk = safeEqualStr(user, config.admin.user);
  // On exécute toujours le hash (anti-énumération par timing), puis le TOTP.
  const pwOk = await verifyPassword(password, config.admin.passwordHash);
  const totpOk = totpVerify(token, config.admin.totpSecret, 1);
  return userOk && pwOk && totpOk;
}

// --- Sessions ----------------------------------------------------------------
interface Session {
  user: string;
  createdAt: number;
  expiresAt: number;
}
const sessions = new Map<string, Session>();

export function createSession(user: string): string {
  const id = randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(id, { user, createdAt: now, expiresAt: now + config.admin.sessionTtlMs });
  return id;
}

/** Retourne la session si valide (et prolonge le TTL glissant), sinon null. */
export function getSession(id: string | undefined): Session | null {
  if (!id) return null;
  const s = sessions.get(id);
  if (!s) return null;
  if (s.expiresAt <= Date.now()) {
    sessions.delete(id);
    return null;
  }
  s.expiresAt = Date.now() + config.admin.sessionTtlMs; // glissant
  return s;
}

/**
 * Vrai si la session existe encore et n'a pas expiré — SANS prolonger son TTL.
 *
 * `getSession` fait glisser l'échéance à chaque appel, ce qui est juste pour une requête du
 * visiteur mais faux pour une vérification périodique : un flux qui se contrôle lui-même
 * toutes les deux secondes maintiendrait la session ouverte indéfiniment, et un onglet oublié
 * suffirait à ne jamais laisser expirer un accès au tableau de bord.
 */
export function sessionEncoreValide(id: string | undefined): boolean {
  if (!id) return false;
  const s = sessions.get(id);
  return Boolean(s && s.expiresAt > Date.now());
}

export function destroySession(id: string | undefined): void {
  if (id) sessions.delete(id);
}

/** Purge périodique des sessions expirées. */
export function pruneSessions(): void {
  const now = Date.now();
  for (const [id, s] of sessions) if (s.expiresAt <= now) sessions.delete(id);
}
