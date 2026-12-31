import { describe, it, expect } from 'vitest';
import {
  base32Encode,
  base32Decode,
  totpGenerate,
  totpVerify,
  generateTotpSecret,
  totpKeyuri,
} from '../../src/utils/totp.js';

// Secret de référence RFC 6238 : ASCII "12345678901234567890" (20 octets).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890', 'ascii'));

describe('base32 (RFC 4648)', () => {
  it('encode le secret de référence RFC', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });
  it('round-trip encode/decode', () => {
    const buf = Buffer.from('Hello base32 souverain !', 'utf8');
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
  });
  it('tolère minuscules/espaces/padding', () => {
    expect(base32Decode('gezd gnbv===').equals(base32Decode('GEZDGNBV'))).toBe(true);
  });
});

describe('TOTP (vecteurs officiels RFC 6238, SHA-1, 6 chiffres)', () => {
  const vectors: Array<[number, string]> = [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ];
  for (const [t, code] of vectors) {
    it(`T=${t} → ${code}`, () => {
      expect(totpGenerate(RFC_SECRET, t)).toBe(code);
    });
  }
});

describe('totpVerify', () => {
  it('accepte le code courant', () => {
    expect(totpVerify('287082', RFC_SECRET, 1, 59)).toBe(true);
  });
  it('accepte dans la fenêtre ±1 (±30 s)', () => {
    expect(totpVerify('287082', RFC_SECRET, 1, 59 + 29)).toBe(true); // même pas
    expect(totpVerify(totpGenerate(RFC_SECRET, 1000), RFC_SECRET, 1, 1000 + 30)).toBe(true);
  });
  it('rejette hors fenêtre', () => {
    expect(totpVerify('287082', RFC_SECRET, 1, 59 + 120)).toBe(false);
  });
  it('rejette un format invalide', () => {
    expect(totpVerify('abc', RFC_SECRET, 1, 59)).toBe(false);
    expect(totpVerify('12345', RFC_SECRET, 1, 59)).toBe(false);
  });
});

describe('secret + keyuri', () => {
  it('génère un secret base32 décodable de 20 octets', () => {
    const s = generateTotpSecret();
    expect(base32Decode(s).length).toBe(20);
    expect(totpVerify(totpGenerate(s, 12345), s, 1, 12345)).toBe(true);
  });
  it('keyuri otpauth valide', () => {
    const uri = totpKeyuri('admin', 'pourlepeuple.fr', RFC_SECRET);
    expect(uri).toContain('otpauth://totp/pourlepeuple.fr%3Aadmin');
    expect(uri).toContain(`secret=${RFC_SECRET}`);
    expect(uri).toContain('issuer=pourlepeuple.fr');
  });
});
