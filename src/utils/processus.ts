import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AppError } from './errors.js';
import { produireFichier } from './tmp.js';

/** Code de sortie d'un travail qui a refusé le fichier : son message est sur la sortie standard. */
const CODE_REFUS = 3;
/** Mémoire prise par Node lui-même et par les fichiers lus, qui ne compte pas dans `memoireMo`. */
const HORS_TAS_MO = 600;

export interface OptionsApart {
  /** Mémoire JavaScript permise, en Mo. */
  memoireMo?: number;
  delaiMs: number;
  /** Texte envoyé sur l'entrée standard, pour des arguments trop longs ou trop riches. */
  entree?: string;
  /** Dossier de sortie du module, à la place de celui du site. */
  dossier?: string;
  /** Erreur rendue si le processus dépasse sa mémoire ou son délai, ou s'il plante. */
  echec: AppError;
}

/** Mémoire occupée par un processus, en Mo. 0 hors de Linux ou s'il vient de finir. */
async function memoireOccupee(pid: number | undefined): Promise<number> {
  const pages = await readFile(`/proc/${pid}/statm`, 'utf8').then((s) => Number(s.split(' ')[1]), () => 0);
  return (pages * 4096) / 1024 ** 2;
}

/**
 * Exécute un module de `src/workers/` dans son propre processus.
 *
 * Le site tient dans un seul processus : un fichier piégé qui épuise la mémoire ou calcule sans
 * fin l'arrêterait pour tout le monde. Ici, seul le processus à part tombe.
 *
 * Rend ce que le module a écrit sur sa sortie standard.
 */
export function executerApart(module: string, args: string[], opts: OptionsApart): Promise<string> {
  // En développement et dans les tests, le module est en TypeScript : tsx le charge.
  const ext = path.extname(fileURLToPath(import.meta.url));
  const tsx = ext === '.ts' ? ['--import', pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href] : [];
  const memoire = opts.memoireMo ? [`--max-old-space-size=${opts.memoireMo}`] : [];
  const fichier = fileURLToPath(new URL(`../workers/${module}${ext}`, import.meta.url));

  return new Promise((resolve, reject) => {
    let garde: ReturnType<typeof setInterval> | undefined;
    const enfant = execFile(process.execPath, [...memoire, ...tsx, fichier, ...args], {
      timeout: opts.delaiMs,
      killSignal: 'SIGKILL',
      maxBuffer: 1024 * 1024,
      windowsHide: true,
      env: opts.dossier ? { ...process.env, OUTPUT_DIR: opts.dossier } : process.env,
    }, (err, stdout, stderr) => {
      clearInterval(garde);
      if (!err) return resolve(stdout);
      if (err.code === CODE_REFUS) {
        try {
          const { message, statusCode } = JSON.parse(stdout) as { message: string; statusCode: number };
          return reject(new AppError(message, statusCode));
        } catch { /* sortie illisible : échec ordinaire */ }
      }
      // eslint-disable-next-line no-console
      if (err.code === 1) console.error(`[${module}]`, stderr.slice(0, 2_000));
      return reject(opts.echec);
    });
    // Un processus déjà tombé ne lit plus son entrée : l'erreur est rendue plus haut.
    enfant.stdin?.on('error', () => {});
    enfant.stdin?.end(opts.entree ?? '');
    // `--max-old-space-size` ne compte pas les tampons : on regarde aussi la mémoire réelle.
    if (opts.memoireMo && process.platform === 'linux') {
      const max = opts.memoireMo + HORS_TAS_MO;
      garde = setInterval(() => {
        void memoireOccupee(enfant.pid).then((mo) => { if (mo > max) enfant.kill('SIGKILL'); });
      }, 200);
    }
  });
}

/** Comme `executerApart`, pour un travail qui écrit un fichier : rend son chemin. */
export function produireApart(module: string, travail: string, args: string[], nom: string, opts: OptionsApart): Promise<string> {
  return produireFichier(nom, (sortie) => executerApart(module, [travail, sortie, ...args], opts));
}

/** À appeler une fois, à la fin d'un module de `src/workers/`. */
export function lancerTravail(travail: (args: string[]) => Promise<void>): void {
  travail(process.argv.slice(2)).then(() => process.exit(0), (err: unknown) => {
    if (!(err instanceof AppError)) {
      // Sans le message, qui peut citer le contenu du fichier : le type et l'endroit suffisent.
      const { name, stack = '' } = err as Error;
      process.stderr.write([name, ...stack.split('\n').filter((l) => /^\s+at /.test(l))].join('\n'), () => process.exit(1));
      return;
    }
    process.stdout.write(JSON.stringify({ message: err.message, statusCode: err.statusCode }), () => process.exit(CODE_REFUS));
  });
}

/** `lancerTravail` pour un module lancé par `produireApart` : `<travail> <sortie> <arguments…>`. */
export function lancerTravaux(travaux: Record<string, (sortie: string, ...args: string[]) => Promise<void>>): void {
  lancerTravail(([travail, sortie, ...args]) => travaux[travail!]!(sortie!, ...args));
}
