import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

/**
 * TOTP (RFC 6238) + HOTP (RFC 4226) + base32 (RFC 4648), 100 % `node:crypto`, zéro dépendance.
 * Compatible Google Authenticator / Aegis / FreeOTP (SHA-1, 6 chiffres, pas de 30 s).
 * Validé contre les vecteurs de test officiels RFC 6238 (voir tests/unit/totp.test.ts).
 */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error('Secret base32 invalide.');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** HOTP (RFC 4226) : code à `digits` chiffres pour un compteur 64 bits. */
export function hotp(secret: Buffer, counter: number, digits = DIGITS): string {
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x1_0000_0000), 0);
  buf.writeUInt32BE(counter % 0x1_0000_0000, 4);
  const mac = createHmac('sha1', secret).update(buf).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  return (bin % 10 ** digits).toString().padStart(digits, '0');
}

/** TOTP (RFC 6238) : génère le code courant (ou à `atSeconds` pour les tests). */
export function totpGenerate(secretBase32: string, atSeconds?: number): string {
  const t = atSeconds ?? Math.floor(Date.now() / 1000);
  return hotp(base32Decode(secretBase32), Math.floor(t / STEP_SECONDS));
}

/**
 * Vérifie un code TOTP avec une fenêtre de tolérance ±`window` pas (défaut ±1 = ±30 s),
 * en comparaison à temps constant (anti timing-attack).
 */
export function totpVerify(token: string, secretBase32: string, window = 1, atSeconds?: number): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  const t = atSeconds ?? Math.floor(Date.now() / 1000);
  const counter = Math.floor(t / STEP_SECONDS);
  const secret = base32Decode(secretBase32);
  const provided = Buffer.from(token);
  let ok = false;
  for (let w = -window; w <= window; w += 1) {
    const candidate = Buffer.from(hotp(secret, counter + w));
    if (candidate.length === provided.length && timingSafeEqual(candidate, provided)) ok = true;
  }
  return ok;
}

/** Génère un secret base32 aléatoire (160 bits par défaut). */
export function generateTotpSecret(bytes = 20): string {
  return base32Encode(randomBytes(bytes));
}

/** URI `otpauth://` à encoder en QR pour l'enrôlement dans une app d'authentification. */
export function totpKeyuri(user: string, issuer: string, secretBase32: string): string {
  const label = encodeURIComponent(`${issuer}:${user}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
