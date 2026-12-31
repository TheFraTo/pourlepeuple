import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runHeavy } from './concurrency.js';

const execFileAsync = promisify(execFile);

export interface RunResult {
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  timeoutMs?: number;
}

/**
 * Lance un binaire externe SANS shell (execFile) : les arguments — y compris
 * les chemins de fichiers — ne sont jamais interprétés par un shell, ce qui
 * élimine tout risque d'injection de commande.
 */
export async function run(bin: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  // Encadré par la file d'attente : limite les binaires lourds concurrents (gs, soffice, tesseract, dcraw…).
  return runHeavy(async () => {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      timeout: opts.timeoutMs ?? 120_000,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    return {
      stdout: stdout.toString(),
      stderr: stderr.toString(),
    };
  });
}

/** Vérifie qu'un binaire est invocable (gs, pandoc, ffmpeg…). `-version` couvre ffmpeg. */
export async function isBinaryAvailable(bin: string): Promise<boolean> {
  for (const flag of ['--version', '-version', '-v']) {
    try {
      await execFileAsync(bin, [flag], { timeout: 5_000, windowsHide: true });
      return true;
    } catch {
      // essaie le flag suivant
    }
  }
  return false;
}
