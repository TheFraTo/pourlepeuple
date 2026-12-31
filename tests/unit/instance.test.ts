import { afterEach, describe, expect, it, vi } from 'vitest';

/** Les pages légales prennent l'éditeur, le contact et l'hébergeur dans l'environnement. */
async function charger(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import('../../src/config/instance.js');
}

afterEach(() => vi.unstubAllEnvs());

describe('identité de l’instance', () => {
  it('remplit les jetons, et échappe ce qui vient de la configuration', async () => {
    const { completerInstance } = await charger({
      SITE_PUBLISHER: 'Association <b>Exemple</b>',
      SITE_CONTACT_EMAIL: 'contact@example.org',
      SITE_HOSTING: 'Hébergeur SA | 1 rue de l’Exemple',
    });
    expect(completerInstance('{{PUBLISHER}}')).toBe('Association &lt;b&gt;Exemple&lt;/b&gt;');
    expect(completerInstance('{{CONTACT}}')).toBe('<a href="mailto:contact@example.org">contact@example.org</a>');
    expect(completerInstance('{{HOSTING}}')).toBe('<p>Hébergeur SA<br />1 rue de l’Exemple</p>');
  });

  it('montre clairement ce qui manque', async () => {
    const { completerInstance } = await charger({ SITE_PUBLISHER: '', SITE_CONTACT_EMAIL: '', SITE_HOSTING: '' });
    expect(completerInstance('{{PUBLISHER}} {{CONTACT}} {{HOSTING}}')).toBe(
      '[À compléter : SITE_PUBLISHER] [À compléter : SITE_CONTACT_EMAIL] <p>[À compléter : SITE_HOSTING]</p>',
    );
  });
});
