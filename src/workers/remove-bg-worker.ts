/**
 * Worker isolé de détourage (suppression d'arrière-plan).
 *
 * Lancé dans un PROCESS SÉPARÉ par remove-bg.service : les 1,2 à 2,5 Go de RAM du modèle ONNX
 * sont ainsi libérés dès la sortie du process, et un éventuel crash natif (onnxruntime)
 * n'emporte pas l'app principale. Communication minimale : arguments + fichiers.
 *
 * Usage : node remove-bg-worker.js <inputPath> <outputPath> <model>
 *   exit 0 → OK (PNG écrit dans outputPath)
 *   exit 1 → échec (format non géré / inférence)
 *   exit 2 → arguments invalides
 */
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { removeBackground } from '@imgly/background-removal-node';
import { SHARP_INPUT } from '../services/image/process.js';

// @imgly ne fournit que 'small' et 'medium' ('large' est dans l'enum du schéma mais sans fichier
// modèle → échec). On rabat toute autre valeur sur 'medium'.
type Model = 'small' | 'medium';
const MODELS = new Set<Model>(['small', 'medium']);

async function main(): Promise<void> {
  const inputPath = process.argv[2];
  const outputPath = process.argv[3];
  const model = (process.argv[4] ?? 'medium') as Model;

  if (!inputPath || !outputPath) {
    process.stderr.write('args invalides : <inputPath> <outputPath> [small|medium]\n');
    process.exit(2);
  }
  // Rabat toute qualité non disponible (dont l'ancien 'large') sur 'medium'.
  const m: Model = MODELS.has(model) ? model : 'medium';

  // Normalisation PNG via sharp (entrée fiable, tout format ; plafond anti-image-bombe SHARP_INPUT)
  // puis Blob : @imgly gère mal les chemins absolus (vus comme des URL) → on passe les octets.
  const pngBuffer = await sharp(inputPath, SHARP_INPUT).png().toBuffer();
  const blob = await removeBackground(new Blob([pngBuffer], { type: 'image/png' }), {
    model: m,
    output: { format: 'image/png' },
  });
  await writeFile(outputPath, Buffer.from(await blob.arrayBuffer()));
  process.exit(0); // sortie forcée → libère immédiatement la RAM du modèle
}

main().catch((err: unknown) => {
  process.stderr.write(`detourage: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
