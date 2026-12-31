import { scrypt, randomBytes, timingSafeEqual, type BinaryLike, type ScryptOptions } from 'node:crypto';

/**
 * Hachage de mot de passe via **scrypt** (`node:crypto`, KDF résistant au matériel, zéro dépendance).
 *
 * DOUBLE FORMAT (rétro-compatibilité — IMPORTANT) :
 *   - Nouveau format (écrit par hashPassword) :
 *       « scrypt$N$r$p$saltHex$hashHex »
 *     Les paramètres de coût (N, r, p) sont encodés dans la chaîne, ce qui
 *     permet de les renforcer à l'avenir sans casser les hash existants.
 *   - Ancien format (toléré en lecture seule par verifyPassword) :
 *       « saltHex:hashHex »
 *     Vérifié avec les paramètres scrypt par défaut de Node (N=16384, r=8, p=1).
 *     Des installations existantes l'utilisent encore : il DOIT continuer de
 *     fonctionner. Seuls les mots de passe nouvellement définis utilisent le
 *     nouveau format renforcé.
 *
 * Vérification systématiquement à temps constant (timingSafeEqual).
 */
// Wrapper promisifié acceptant les options scrypt (promisify(scrypt) perd la surcharge à 4 args).
function scryptAsync(password: BinaryLike, salt: BinaryLike, keylen: number, options?: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const cb = (err: Error | null, derivedKey: Buffer): void => { if (err) reject(err); else resolve(derivedKey); };
    if (options) scrypt(password, salt, keylen, options, cb);
    else scrypt(password, salt, keylen, cb);
  });
}
const KEY_LEN = 64;

// Paramètres renforcés pour les NOUVEAUX hash (le défaut Node est N=16384).
const NEW_N = 32768;
const NEW_R = 8;
const NEW_P = 1;
// maxmem doit être assez grand pour N=32768/r=8 (≈ 128 * N * r ≈ 32 Mo, marge ×2).
const MAXMEM = 128 * NEW_N * NEW_R * 2;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = (await scryptAsync(password, salt, KEY_LEN, {
    N: NEW_N,
    r: NEW_R,
    p: NEW_P,
    maxmem: MAXMEM,
  })) as Buffer;
  return `scrypt$${NEW_N}$${NEW_R}$${NEW_P}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  // --- Nouveau format : « scrypt$N$r$p$saltHex$hashHex » ---
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 6) return false;
    const [, nStr, rStr, pStr, saltHex, keyHex] = parts;
    const N = Number(nStr);
    const r = Number(rStr);
    const p = Number(pStr);
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
    if (N <= 1 || r <= 0 || p <= 0) return false;
    if (!saltHex || !keyHex) return false;
    let salt: Buffer;
    let expected: Buffer;
    try {
      salt = Buffer.from(saltHex, 'hex');
      expected = Buffer.from(keyHex, 'hex');
    } catch {
      return false;
    }
    if (salt.length === 0 || expected.length === 0) return false;
    // maxmem dimensionné sur les paramètres lus (avec marge ×2).
    const maxmem = 128 * N * r * 2;
    let key: Buffer;
    try {
      key = (await scryptAsync(password, salt, expected.length, { N, r, p, maxmem })) as Buffer;
    } catch {
      return false;
    }
    return key.length === expected.length && timingSafeEqual(key, expected);
  }

  // --- Ancien format : « saltHex:hashHex » (paramètres scrypt par défaut de Node) ---
  const [saltHex, keyHex] = stored.split(':');
  if (!saltHex || !keyHex) return false;
  let expected: Buffer;
  let salt: Buffer;
  try {
    salt = Buffer.from(saltHex, 'hex');
    expected = Buffer.from(keyHex, 'hex');
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length === 0) return false;
  const key = (await scryptAsync(password, salt, expected.length)) as Buffer;
  return key.length === expected.length && timingSafeEqual(key, expected);
}
