import { writeSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import { NON_LATIN_MESSAGE } from '../services/pdf/text-encoding.js';
import { AppError } from '../utils/errors.js';
import { lancerTravail } from '../utils/processus.js';

/**
 * Exécute une fonction de `src/services/pdf/` dans un processus à part, pour `apart.ts`.
 *
 * L'appel arrive en JSON sur l'entrée standard, le résultat repart en JSON sur la sortie.
 */
// pdf-lib signale chaque objet abîmé : des mégaoctets de texte sur un gros fichier.
console.warn = () => {};

lancerTravail(async () => {
  const { module, fonction, args } = JSON.parse(await text(process.stdin)) as { module: string; fonction: string; args: unknown[] };
  const service = await import(`../services/pdf/${module}.js`) as Record<string, (...a: unknown[]) => Promise<unknown>>;
  // En JSON, un argument absent devient `null`.
  const resultat = await service[fonction]!(...args.map((a) => a ?? undefined)).catch((e: unknown) => {
    if (e instanceof Error && e.message.startsWith('WinAnsi cannot encode')) throw new AppError(NON_LATIN_MESSAGE, 422);
    throw e;
  });
  writeSync(1, JSON.stringify(resultat ?? null));
});
