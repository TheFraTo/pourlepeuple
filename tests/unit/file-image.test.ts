import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { encodeImage } from '../../src/services/image/process.js';
import { replaceColorImage } from '../../src/services/image/channel.service.js';
import { heavyStats } from '../../src/utils/concurrency.js';
import { outputPath } from '../../src/utils/tmp.js';
import { writeFile } from 'node:fs/promises';

/**
 * La file lourde doit réellement borner le travail image.
 *
 * Avant ce garde-fou, 14 services image sur 18 n'avaient AUCUNE limite de concurrence :
 * `convert`, `compress`, `crop`, `effects`, `filters`, `geometry` — les plus gourmands en
 * mémoire — pouvaient s'empiler sans borne.
 *
 * Le second test est le plus important : le sémaphore n'est pas réentrant, et
 * `replaceColorImage` détient déjà un créneau quand il encode. S'il en redemandait un, il
 * attendrait un créneau que lui seul peut libérer — 45 s puis une erreur 503.
 */

const pipeline = () => sharp({
  create: { width: 120, height: 90, channels: 3, background: { r: 10, g: 120, b: 200 } },
});

describe('file lourde — travail image', () => {
  it('borne le nombre d’encodages simultanés', async () => {
    const max = heavyStats().max;
    let vuMax = 0;

    // On observe la file pendant que les encodages tournent.
    const sonde = setInterval(() => {
      const a = heavyStats().active;
      if (a > vuMax) vuMax = a;
    }, 2);

    const travaux = Array.from({ length: 8 }, (_, i) => encodeImage(pipeline(), 'png', `file-test-${i}`));
    const resultats = await Promise.all(travaux);
    clearInterval(sonde);

    expect(resultats).toHaveLength(8); // aucun n'est perdu
    for (const r of resultats) expect(r.path).toBeTruthy();

    // Le cœur du test : la file a bien plafonné.
    expect(vuMax).toBeGreaterThan(0); // la sonde a vu passer du travail
    expect(vuMax).toBeLessThanOrEqual(max);

    // Et elle s'est bien vidée : un créneau non libéré bloquerait tout le reste.
    expect(heavyStats().active).toBe(0);
    expect(heavyStats().queued).toBe(0);
  });

  it('n’interbloque pas quand l’appelant détient déjà un créneau', async () => {
    // `replaceColorImage` s'enveloppe lui-même puis encode. Avec une seule variante
    // d'encodage, cet appel se serait attendu lui-même jusqu'au délai de 45 s.
    const src = outputPath('file-test-source.png');
    await writeFile(src, await pipeline().png().toBuffer());

    const lances = Array.from({ length: 4 }, () =>
      replaceColorImage(src, { from: '#0a78c8', to: '#000000', tolerance: 40 }));

    const resultats = await Promise.all(lances);
    expect(resultats).toHaveLength(4);
    for (const r of resultats) expect(r.path).toBeTruthy();
    expect(heavyStats().active).toBe(0);
  }, 20_000);
});
