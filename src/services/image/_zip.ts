import { createWriteStream } from 'node:fs';
import archiver from 'archiver';
import { outputPath } from '../../utils/tmp.js';

/** Assemble des buffers en une archive ZIP et renvoie son chemin. */
export async function zipBuffers(entries: Array<{ name: string; data: Buffer }>, zipName: string): Promise<string> {
  const zipPath = outputPath(zipName);
  const archive = archiver('zip', { zlib: { level: 9 } });
  const output = createWriteStream(zipPath);
  const done = new Promise<void>((resolve, reject) => {
    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);
  });
  archive.pipe(output);
  for (const e of entries) archive.append(e.data, { name: e.name });
  await archive.finalize();
  await done;
  return zipPath;
}
