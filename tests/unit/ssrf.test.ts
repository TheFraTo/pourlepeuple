import { describe, it, expect, vi } from 'vitest';

/** DNS simulé : aucun accès au réseau, et l'on sait exactement ce qui est public ou interne. */
vi.mock('node:dns/promises', () => ({
  // Comme le vrai `getaddrinfo` sous Linux, une IPv6 entre crochets est introuvable.
  lookup: async (hostname: string) => {
    const table: Record<string, string[]> = {
      'public.test': ['93.184.216.34'],
      'interne.test': ['127.0.0.1'],
      'lan.test': ['192.168.1.10'],
      'metadata.test': ['169.254.169.254'],
      // Un nom qui répond par une adresse publique ET une interne : le piège du DNS changeant.
      'mixte.test': ['8.8.8.8', '127.0.0.1'],
      'mixte6.test': ['2001:4860:4860::8888', 'fd00::1'],
    };
    const addrs = table[hostname];
    if (!addrs) throw new Error('ENOTFOUND');
    return addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  },
}));

const { assertPublicUrl, resoudrePublic } = await import('../../src/utils/ssrf.js');

describe('resoudrePublic', () => {
  it('rend l’adresse vérifiée d’un hôte public', async () => {
    await expect(resoudrePublic('public.test')).resolves.toEqual({ address: '93.184.216.34', family: 4 });
    await expect(resoudrePublic('8.8.8.8')).resolves.toEqual({ address: '8.8.8.8', family: 4 });
    await expect(resoudrePublic('[2001:4860:4860::8888]')).resolves.toEqual({ address: '2001:4860:4860::8888', family: 6 });
  });

  it.each([
    'interne.test', 'lan.test', 'metadata.test', 'inconnu.test', '',
    'mixte.test', 'mixte6.test', // une seule adresse interne suffit
    '127.0.0.1', '10.0.0.1', '169.254.169.254', '0.0.0.0',
    '[::1]', '[fd00::1]', '[fe80::1]', '[::ffff:127.0.0.1]', '[::ffff:7f00:1]', '[::7f00:1]',
  ])('refuse %s', async (hote) => {
    await expect(resoudrePublic(hote)).resolves.toBeNull();
  });
});

describe('assertPublicUrl', () => {
  it('accepte une adresse publique', async () => {
    await expect(assertPublicUrl('http://public.test/a')).resolves.toBe('http://public.test/a');
  });
  it('explique le refus à la personne qui a saisi l’adresse', async () => {
    await expect(assertPublicUrl('http://interne.test/')).rejects.toThrow(/anti-SSRF/);
    await expect(assertPublicUrl('http://[::1]/')).rejects.toThrow(/anti-SSRF/);
    await expect(assertPublicUrl('file:///etc/passwd')).rejects.toThrow(/http/);
    await expect(assertPublicUrl('http://inconnu.test/')).rejects.toThrow(/introuvable/);
    await expect(assertPublicUrl('http://public.test:8080/')).rejects.toThrow(/ports/);
  });
});
