import { describe, it, expect } from 'vitest';
import { sanitizeBaseName } from '../../src/utils/tmp.js';
import { compressPdf } from '../../src/services/pdf/compress.service.js';

describe('sanitizeBaseName', () => {
  it('retire le chemin (anti path-traversal)', () => {
    expect(sanitizeBaseName('../../etc/passwd')).toBe('passwd');
  });
  it('neutralise les caractères spéciaux', () => {
    expect(sanitizeBaseName('mon fichié@!.pdf')).toMatch(/^[\w.\- ]+$/);
  });
  it('fallback si vide', () => expect(sanitizeBaseName('')).toBe('file'));
});

describe('compressPdf — validation', () => {
  it('rejette un profil inconnu (400) avant tout appel Ghostscript', async () => {
    await expect(compressPdf('/inexistant.pdf', 'bidon')).rejects.toMatchObject({ statusCode: 400 });
  });
});
