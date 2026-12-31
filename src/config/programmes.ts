import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Où trouver un programme externe quand la configuration ne le dit pas.
 *
 * Sous Linux, le nom suffit. Sous Windows et Mac, les installateurs de LibreOffice et de
 * Ghostscript n'ajoutent pas leur dossier au PATH : on regarde à l'endroit habituel.
 */
const PROGRAMMES_WINDOWS = process.env.ProgramFiles ?? 'C:\\Program Files';

const premierExistant = (chemins: string[], repli: string): string => chemins.find((c) => existsSync(c)) ?? repli;

export function ghostscriptParDefaut(): string {
  if (process.platform !== 'win32') return 'gs';
  const racine = path.join(PROGRAMMES_WINDOWS, 'gs');
  // Un dossier par version (gs10.07.1) : la plus récente d'abord.
  const versions = existsSync(racine)
    ? readdirSync(racine).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    : [];
  return premierExistant(versions.map((v) => path.join(racine, v, 'bin', 'gswin64c.exe')), 'gswin64c');
}

export function libreofficeParDefaut(): string {
  if (process.platform === 'win32') {
    return premierExistant([path.join(PROGRAMMES_WINDOWS, 'LibreOffice', 'program', 'soffice.exe')], 'soffice');
  }
  if (process.platform === 'darwin') {
    return premierExistant(['/Applications/LibreOffice.app/Contents/MacOS/soffice'], 'soffice');
  }
  return 'soffice';
}
