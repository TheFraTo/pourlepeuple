import { outputPath } from '../../utils/tmp.js';
import { runMl } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { executerApart } from '../../utils/processus.js';
import type { ImageResult } from './compress.service.js';

const WORKER_TIMEOUT_MS = 180_000;

// @imgly/background-removal-node ne fournit QUE les modèles 'small' et 'medium' : son schéma
// accepte 'large' dans l'enum, mais aucun fichier modèle 'large' n'existe → l'option « Maximale »
// échouait systématiquement. On n'utilise plus que 'medium' (meilleure qualité réellement fournie)
// et on y rabat toute autre valeur (dont l'ancien 'large') côté service ET worker.
type Model = 'small' | 'medium';
const MODELS = new Set<Model>(['small', 'medium']);

/**
 * Détoure une image (suppression d'arrière-plan) via un modèle ONNX local (@imgly), exécuté
 * dans un PROCESS WORKER ISOLÉ : la RAM (1,2 à 2,5 Go) est libérée dès la fin de l'inférence, et un
 * crash natif n'affecte pas l'app. Encadré par la file ML dédiée (1 à la fois par défaut, X1).
 */
export async function removeImageBackground(inputPath: string, model = 'medium'): Promise<ImageResult> {
  // Rabat toute qualité non disponible (dont l'ancien 'large') sur 'medium'.
  const m: Model = MODELS.has(model as Model) ? (model as Model) : 'medium';

  return runMl(async () => {
    const out = outputPath('sans-fond.png');
    await executerApart('remove-bg-worker', [inputPath, out, m], {
      delaiMs: WORKER_TIMEOUT_MS,
      echec: new AppError('Le détourage a échoué (image non prise en charge ou délai dépassé).', 422),
    });
    return { path: out, ext: 'png' };
  });
}
