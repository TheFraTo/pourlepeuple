import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { config } from '../src/config/env.js';

/**
 * Permet d'ignorer un test quand le programme dont il dépend n'est pas installé :
 *
 *     it.skipIf(sans.ghostscript)('…', async () => { … });
 *
 * L'intégration continue pose EXIGER_PROGRAMMES=1 : plus rien n'est ignoré, et un programme
 * manquant fait échouer la suite au lieu de la rendre verte pour de mauvaises raisons.
 */
const absent = (bin: string): boolean => {
  if (process.env.EXIGER_PROGRAMMES === '1') return false;
  if (path.isAbsolute(bin)) return !existsSync(bin);
  return spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin], { stdio: 'ignore' }).status !== 0;
};

export const sans = {
  ghostscript: absent(config.ghostscript.bin),
  libreoffice: absent(config.libreoffice.bin),
  qpdf: absent(config.qpdf.bin),
  ffmpeg: absent(config.ffmpeg.bin),
  chromium: absent(chromium.executablePath()),
};
