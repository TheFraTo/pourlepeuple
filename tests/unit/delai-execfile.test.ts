import { describe, it, expect } from 'vitest';
import { run } from '../../src/utils/exec.js';
import { estDelaiDepasse } from '../../src/utils/errors.js';

/**
 * `estDelaiDepasse` repose sur une propriété de l'erreur de `execFile` : `killed`.
 *
 * L'éprouver sur une erreur fabriquée à la main ne prouverait que la justesse de la
 * fabrication. On lance donc de vrais processus avec la vraie fonction `run()` : l'un dépasse
 * son délai, l'autre échoue tout seul. Seul le premier doit être reconnu comme un délai, sinon
 * un document simplement illisible recevrait le message « trop long ou trop complexe ».
 */
describe('reconnaître un délai dépassé', () => {
  it('un processus tué par son délai est reconnu', async () => {
    const err = await run(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { timeoutMs: 300 })
      .then(() => null, (e: unknown) => e);
    expect(err, 'le processus aurait dû être interrompu').not.toBeNull();
    expect(estDelaiDepasse(err)).toBe(true);
  });

  it('un processus qui échoue de lui-même n’est PAS un délai dépassé', async () => {
    const err = await run(process.execPath, ['-e', 'process.exit(3)'], { timeoutMs: 10_000 })
      .then(() => null, (e: unknown) => e);
    expect(err, 'le processus aurait dû échouer').not.toBeNull();
    expect(estDelaiDepasse(err)).toBe(false);
  });
});
