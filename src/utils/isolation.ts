import { execFile } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { promisify } from 'node:util';
import { config } from '../config/env.js';

const execFileAsync = promisify(execFile);

/**
 * Isolation des convertisseurs externes (pandoc, LibreOffice).
 *
 * Ces deux programmes vont RÉELLEMENT chercher les ressources citées dans les documents
 * qu'on leur confie : une image `http://…` est téléchargée, un chemin local est lu et
 * incorporé. Comme les documents viennent des visiteurs, c'est une porte ouverte sur le
 * réseau interne du serveur (SSRF) et sur ses fichiers. Vérifié avec un
 * serveur d'écoute : pandoc sans `--sandbox` ET LibreOffice émettent tous deux la requête.
 *
 * On ne s'en remet pas à un filtrage du document : aucune expression régulière ne couvrira
 * tous les encodages, toutes les balises et tous les conteneurs binaires — un `.docx` cache
 * sa référence dans du XML compressé. On retire la capacité elle-même, au niveau du noyau.
 *
 * Trois protections :
 *  - `isolerCompletement` (bubblewrap) : ni réseau, ni système de fichiers au-delà de `/usr`.
 *    pandoc s'en contente.
 *  - `isolerBureautique` (bubblewrap) : ni réseau, ni données. LibreOffice a besoin du reste du
 *    système : il le voit en lecture seule, moins les dossiers où vivent des données.
 *  - `isolerReseau` (unshare) : repli de la précédente quand bubblewrap manque. Seul le réseau est
 *    retiré, et le profil de `libreoffice-profil.ts` ne bloque qu'une partie des liens locaux.
 */

export interface Commande {
  bin: string;
  args: string[];
}

/**
 * Les montages de l'enveloppe bubblewrap, construits UNE SEULE FOIS et partagés entre la
 * détection et l'usage réel.
 *
 * C'est le cœur de la correction d'un défaut qui rendait la protection inopérante en
 * silence : la détection lançait `/bin/true` sans monter `/bin`, échouait donc toujours
 * (« execvp /bin/true: No such file or directory ») et faisait retomber le site sur le repli
 * — trois outils cassés sans le moindre signal. Une sonde qui ne s'exécute pas
 * dans le même environnement que la commande réelle ne prouve rien.
 */
function montagesBwrap(repertoiresEcrivables: string[]): string[] {
  const args = [
    '--ro-bind', '/usr', '/usr',
    '--dev', '/dev',
    '--proc', '/proc',
    // Un /tmp neuf et vide : le programme y travaille sans voir celui de l'hôte.
    '--tmpfs', '/tmp',
    '--unshare-all',
    '--die-with-parent',
    // Détache du terminal : le processus ne peut pas réinjecter de touches dans la session.
    '--new-session',
  ];
  // Sur Debian moderne ces chemins sont des liens vers /usr ; `-try` ne fait rien s'ils manquent.
  for (const lien of ['/lib', '/lib64', '/bin', '/sbin']) {
    args.push('--ro-bind-try', lien, lien);
  }
  for (const dir of repertoiresEcrivables) {
    args.push('--bind', dir, dir);
  }
  // Répertoire courant explicite : sans lui, pandoc résout les chemins relatifs depuis un
  // emplacement implicite qui n'existe pas forcément dans la vue réduite.
  if (repertoiresEcrivables[0]) args.push('--chdir', repertoiresEcrivables[0]);
  return args;
}

/** Dossiers où vivent des données. `/opt` n'y est pas : LibreOffice peut y être installé. */
const DOSSIERS_DE_DONNEES = ['/home', '/root', '/var', '/srv', '/mnt', '/media', '/run'];

/** Montages pour LibreOffice, partagés eux aussi entre la détection et l'usage réel. */
function montagesBureautique(dossier: string): string[] {
  const caches = [...DOSSIERS_DE_DONNEES, process.cwd()].filter((d) => existsSync(d)).map((d) => realpathSync(d));
  const travail = realpathSync(dossier);
  return [
    '--ro-bind', '/', '/',
    '--dev', '/dev',
    '--proc', '/proc',
    '--tmpfs', '/tmp',
    ...caches.flatMap((d) => ['--tmpfs', d]),
    '--ro-bind-try', '/var/cache/fontconfig', '/var/cache/fontconfig',
    // En dernier : ce dossier est à l'intérieur d'un de ceux qui viennent d'être masqués.
    '--bind', travail, travail,
    '--chdir', travail,
    '--unshare-all',
    '--die-with-parent',
    '--new-session',
  ];
}

let bwrapOk: boolean | null = null;
let bureautiqueOk: boolean | null = null;
let unshareOk: boolean | null = null;

async function tenter(bin: string, args: string[]): Promise<boolean> {
  try {
    await execFileAsync(bin, args, { timeout: 8_000, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * bubblewrap est-il réellement utilisable ? On lance un vrai processus AVEC LES MONTAGES
 * DÉFINITIFS, pas une simple vérification de présence : un `bwrap` installé mais bridé par
 * la politique du conteneur répondrait présent tout en échouant à l'usage.
 *
 * `/usr/bin/true` et non `/bin/true` : seul `/usr` est garanti monté ici.
 */
export async function bubblewrapDisponible(): Promise<boolean> {
  if (bwrapOk === null) {
    bwrapOk = await tenter('bwrap', [...montagesBwrap(repertoiresDeTravail()), '/usr/bin/true']);
  }
  return bwrapOk;
}

/** `unshare --net` est-il utilisable sans privilèges ? */
export async function unshareDisponible(): Promise<boolean> {
  if (unshareOk === null) {
    unshareOk = await tenter('unshare', ['--net', '--map-root-user', '/usr/bin/true']);
  }
  return unshareOk;
}

/**
 * Enferme une commande sans réseau NI système de fichiers, hors des répertoires cités.
 *
 * Ce qui n'est pas monté n'existe pas pour le processus : `/etc`, `/home`, `/root` et `/var`
 * sont absents de sa vue — vérifié, `cat /etc/passwd` répond « No such file or directory ».
 *
 * `repertoiresEcrivables` doit couvrir l'entrée ET la sortie : elles ne vivent pas au même
 * endroit, et en oublier une donne « fichier introuvable » ou un refus d'écriture.
 */
export async function isolerCompletement(
  cmd: Commande,
  repertoiresEcrivables: string[],
): Promise<Commande> {
  if (!(await bubblewrapDisponible())) return cmd;
  return { bin: 'bwrap', args: [...montagesBwrap(repertoiresEcrivables), cmd.bin, ...cmd.args] };
}

/**
 * Retire le réseau à une commande, en lui laissant le système de fichiers.
 *
 * Pour les programmes trop exigeants pour bubblewrap. `--map-root-user` est nécessaire pour
 * créer l'espace de noms sans privilèges ; il n'accorde aucun droit supplémentaire sur le
 * disque — vérifié, `/etc/shadow` reste illisible.
 */
export async function isolerReseau(cmd: Commande): Promise<Commande> {
  if (!(await unshareDisponible())) return cmd;
  return { bin: 'unshare', args: ['--net', '--map-root-user', cmd.bin, ...cmd.args] };
}

/** LibreOffice démarre-t-il dans son enveloppe ? On le lance vraiment, avec les montages définitifs. */
export async function bureautiqueIsolable(): Promise<boolean> {
  if (bureautiqueOk === null) {
    bureautiqueOk = process.platform === 'linux' && existsSync(config.dirs.output)
      && await tenter('bwrap', [...montagesBureautique(config.dirs.output), config.libreoffice.bin, '--version']);
  }
  return bureautiqueOk;
}

/**
 * Enferme LibreOffice : ni réseau, ni aucune donnée hors de `dossier`, qui doit contenir
 * l'entrée, la sortie et le profil.
 *
 * Un document peut citer un fichier par son chemin de bien des façons (image de fond, HTML
 * renommé en .doc, RTF…). Plutôt que de toutes les reconnaître, on retire les fichiers.
 */
export async function isolerBureautique(cmd: Commande, dossier: string): Promise<Commande> {
  if (!(await bureautiqueIsolable())) return isolerReseau(cmd);
  return { bin: 'bwrap', args: [...montagesBureautique(dossier), cmd.bin, ...cmd.args] };
}

/** Les répertoires de travail que les convertisseurs doivent pouvoir lire et écrire. */
export function repertoiresDeTravail(): string[] {
  return [config.dirs.upload, config.dirs.output];
}

/**
 * État de l'isolation, à journaliser au démarrage.
 *
 * Un repli silencieux est le pire des deux mondes : pandoc repasse sous `--sandbox` et rend
 * des 500 opaques sur docx/odt/epub, sans que personne ne sache pourquoi. Mieux vaut le dire
 * une fois, fort, au démarrage du serveur.
 */
export async function etatIsolation(): Promise<{ bwrap: boolean; bureautique: boolean; unshare: boolean; message: string }> {
  const [bwrap, bureautique, unshare] = await Promise.all([bubblewrapDisponible(), bureautiqueIsolable(), unshareDisponible()]);
  const manques: string[] = [];
  if (!bwrap) manques.push('bubblewrap absent — pandoc repasse sous --sandbox : Markdown vers docx, odt et epub resteront en échec');
  if (!bureautique) {
    manques.push(unshare
      ? 'LibreOffice absent, ou impossible à enfermer dans bubblewrap — il n’a pas de réseau, mais un document déposé peut lui faire incorporer une image du serveur'
      : 'LibreOffice non isolé — un document déposé peut lui faire suivre des liens vers le réseau et vers les images du serveur');
  }
  return {
    bwrap,
    bureautique,
    unshare,
    message: manques.length ? `Isolation incomplète. ${manques.join('. ')}.` : 'Isolation des convertisseurs active (bubblewrap).',
  };
}
