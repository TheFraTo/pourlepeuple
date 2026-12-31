import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const reglage = (chemin: string, nom: string, valeur: string): string => (
  `<item oor:path="/org.openoffice.Office.${chemin}"><prop oor:name="${nom}" oor:op="fuse"><value>${valeur}</value></prop></item>`
);

const REGLAGES = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${[
    // Première barrière : LibreOffice n'ouvre pas la plupart des fichiers et adresses que le
    // document cite. Certaines formes passent (fond de page, HTML renommé en .doc) : c'est
    // `isolerBureautique` qui les arrête.
    reglage('Common/Security/Scripting', 'BlockUntrustedRefererLinks', 'true'),
    reglage('Common/Security/Scripting', 'DisableMacrosExecution', 'true'),
    reglage('Common/Security/Scripting', 'MacroSecurityLevel', '3'),
    // Mise à jour des liens : jamais (Writer 2 = jamais, Calc 1 = jamais).
    reglage('Writer/Content/Update', 'Link', '2'),
    reglage('Calc/Content/Update', 'Link', '1'),
  ].join('\n')}
</oor:items>
`;

/**
 * Crée un profil LibreOffice neuf dans `dossier` et rend l'argument qui le désigne.
 *
 * Un profil par conversion évite les conflits entre conversions simultanées.
 */
export async function argumentProfil(dossier: string): Promise<string> {
  const profil = path.join(dossier, 'profil');
  await mkdir(path.join(profil, 'user'), { recursive: true });
  await writeFile(path.join(profil, 'user', 'registrymodifications.xcu'), REGLAGES, 'utf8');
  return `-env:UserInstallation=${pathToFileURL(profil).href}`;
}
