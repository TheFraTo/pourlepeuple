import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtemp, writeFile, readFile, readdir, rm, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Garde-fou de persistance des métriques.
 *
 * Ces tests couvrent la distinction qui a coûté cher : mettre le fichier illisible à
 * l'abri N'EST PAS une raison de geler l'écriture. Une première version gelait dans les
 * deux cas — le fichier était sauvé, mais tout ce qui arrivait ensuite ne vivait plus
 * qu'en mémoire et disparaissait au redémarrage suivant. Le garde-fou anti-perte
 * provoquait lui-même la perte.
 */

const METRICS_FILE_INITIAL = process.env.METRICS_FILE;
const aNettoyer: string[] = [];

afterEach(async () => {
  vi.useRealTimers();
  vi.doUnmock('node:fs/promises');
  if (METRICS_FILE_INITIAL === undefined) delete process.env.METRICS_FILE;
  else process.env.METRICS_FILE = METRICS_FILE_INITIAL;
  for (const d of aNettoyer.splice(0)) await rm(d, { recursive: true, force: true });
});

/** Charge une instance neuve du service, pointée sur un fichier de test. */
async function serviceAvec(fichier: string) {
  process.env.METRICS_FILE = fichier;
  vi.resetModules(); // le chemin est lu à l'import du module de configuration
  return import('../../src/services/metrics/metrics.service.js');
}

async function dossierTemporaire(): Promise<string> {
  const d = await mkdtemp(path.resolve('tmp', 'pp-metrics-'));
  aNettoyer.push(d);
  return d;
}

describe('métriques — garde-fou de persistance', () => {
  it('met le fichier illisible de côté ET continue de sauvegarder', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    await writeFile(fichier, '{ ceci nest pas du JSON', 'utf8');

    const M = await serviceAvec(fichier);
    await M.loadMetrics();

    const sante = M.persistenceHealth();
    expect(sante.fichierCorrompu).not.toBe('');
    // Le point de la régression : une fois la copie à l'abri, il n'y a plus rien à
    // écraser, donc plus aucune raison de refuser d'écrire.
    expect(sante.gele).toBe(false);

    M.recordHttp({ method: 'GET', route: '/', status: 200, ms: 1, ip: '203.0.113.9' });
    await M.flushMetrics();

    const fichiers = await readdir(dir);
    expect(fichiers.some((n) => n.includes('corrompu'))).toBe(true); // la copie survit
    expect(fichiers).toContain('metrics.json'); // et l'on écrit de nouveau
  });

  it('gèle SEULEMENT si la mise à l’abri échoue, et ne touche alors pas au fichier', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    const CONTENU = 'contenu illisible mais precieux';
    await writeFile(fichier, CONTENU, 'utf8');

    // Horloge figée : le nom de destination devient prévisible, ce qui permet de le
    // rendre indisponible et donc de faire échouer le renommage de façon déterministe
    // (un chmod ne servirait à rien sous Windows).
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-22T10:00:00.000Z'));
    const destination = `${fichier}.corrompu-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    await mkdir(destination);
    await writeFile(path.join(destination, 'occupe.txt'), 'x', 'utf8'); // non vide → renommage refusé

    const M = await serviceAvec(fichier);
    await M.loadMetrics();
    vi.useRealTimers();

    expect(M.persistenceHealth().gele).toBe(true);
    expect(M.persistenceHealth().fichierCorrompu).toBe(''); // rien n'a été mis de côté

    // Gelé : le fichier illisible ne doit pas être écrasé, c'est la seule copie.
    M.recordHttp({ method: 'GET', route: '/', status: 200, ms: 1, ip: '203.0.113.10' });
    await M.flushMetrics();
    expect(await readFile(fichier, 'utf8')).toBe(CONTENU);
  });

  it('un fichier absent est le cas normal : ni alerte, ni gel', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');

    const M = await serviceAvec(fichier);
    await M.loadMetrics();

    const sante = M.persistenceHealth();
    expect(sante.gele).toBe(false);
    expect(sante.fichierCorrompu).toBe('');
    expect(sante.derniereErreur).toBe('');
  });
});

/**
 * L'écriture elle-même.
 *
 * Après une coupure brutale, le système peut avoir enregistré le renommage du fichier mais pas
 * encore son contenu : on retrouve la bonne taille, remplie d'octets nuls.
 */
describe('métriques — écriture sûre', () => {
  it('force le contenu complet sur le disque AVANT de remplacer le fichier', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    const journal: string[] = [];

    // Une coupure de courant ne se simule pas ici. Ce qui protège d'elle, c'est un ORDRE :
    // on observe donc les vrais appels au système de fichiers, sans en remplacer aucun.
    vi.doMock('node:fs/promises', async (importOriginal) => {
      const vrai = await importOriginal<typeof import('node:fs/promises')>();
      return {
        ...vrai,
        open: async (...args: Parameters<typeof vrai.open>) => {
          const poignee = await vrai.open(...args);
          const sync = poignee.sync.bind(poignee);
          poignee.sync = async () => {
            await sync();
            JSON.parse(await vrai.readFile(args[0] as string, 'utf8')); // complet, sinon ça lève
            journal.push(`disque ${path.basename(args[0] as string)}`);
          };
          return poignee;
        },
        rename: async (de: string, vers: string) => {
          await vrai.rename(de, vers);
          journal.push(`renommage ${path.basename(de)} vers ${path.basename(vers)}`);
        },
      };
    });

    const M = await serviceAvec(fichier);
    M.recordHttp({ method: 'GET', route: '/', status: 200, ms: 1, ip: '203.0.113.11' });
    await M.flushMetrics();

    expect(journal).toEqual(['disque metrics.json.tmp', 'renommage metrics.json.tmp vers metrics.json']);
  });

  it('plusieurs écritures demandées ensemble réussissent toutes, sans se voler le fichier temporaire', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    const M = await serviceAvec(fichier);

    // Disque bloqué plusieurs minutes : les écritures du minuteur s'accumulent, puis partent
    // d'un coup. La première renommait le fichier temporaire, les suivantes ne le trouvaient
    // plus — d'où les « ENOENT … metrics.json.tmp » en série.
    const issues = await Promise.allSettled(Array.from({ length: 10 }, () => M.flushMetrics()));

    expect(issues.filter((i) => i.status === 'rejected')).toEqual([]);
    expect(M.persistenceHealth().echecs).toBe(0);
    expect(await readdir(dir)).toEqual(['metrics.json']); // aucun temporaire oublié
  });

  it('une écriture demandée pendant une autre contient ce qui s’est passé entre les deux', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    const M = await serviceAvec(fichier);

    // C'est le cas de l'arrêt du serveur : le minuteur vient de lancer une écriture, et la
    // dernière doit emporter les requêtes reçues depuis, pas se contenter de l'autre.
    const premiere = M.flushMetrics();
    M.recordHttp({ method: 'GET', route: '/', status: 200, ms: 1, ip: '203.0.113.12' });
    await M.flushMetrics();

    // `byStatus` est photographié au départ de l'écriture ; `totals`, transmis par référence,
    // contiendrait la requête même si la seconde écriture n'avait pas lieu. Lecture synchrone,
    // pour voir le disque tel qu'il est à l'instant où l'appel rend la main.
    expect(JSON.parse(readFileSync(fichier, 'utf8')).byStatus).toEqual({ 200: 1 });
    await premiere;
  });

  it('après un échec, l’écriture suivante repart normalement', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    const M = await serviceAvec(fichier);
    const muet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const muet2 = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await mkdir(`${fichier}.tmp`); // un dossier à la place du temporaire : écriture impossible
    await expect(M.flushMetrics()).rejects.toThrow();
    expect(M.persistenceHealth().echecs).toBe(1);

    await rm(`${fichier}.tmp`, { recursive: true });
    await M.flushMetrics();
    expect(M.persistenceHealth().echecs).toBe(0);
    expect(await readdir(dir)).toEqual(['metrics.json']);
    muet.mockRestore();
    muet2.mockRestore();
  });

  it('n’écrit ni sel ni empreinte de visiteur, et garde les compteurs après un redémarrage', async () => {
    const dir = await dossierTemporaire();
    const fichier = path.join(dir, 'metrics.json');
    const jour = new Date().toISOString().slice(0, 10);
    // Ancien format : le sel et les empreintes étaient dans le fichier, donc réversibles.
    await writeFile(fichier, JSON.stringify({
      daily: { [jour]: { requests: 5, treatments: 0, salt: 'ancien-sel', visitors: ['aaaa', 'bbbb'], humans: ['cccc'] } },
    }), 'utf8');

    const visite = (ip: string) => ({ method: 'GET', route: '/', status: 200, ms: 1, ip, ua: 'Mozilla/5.0 Firefox/140' });
    let M = await serviceAvec(fichier);
    await M.loadMetrics();
    M.recordHttp(visite('203.0.113.9'));
    M.recordHttp(visite('203.0.113.9'));
    await M.flushMetrics();

    const brut = await readFile(fichier, 'utf8');
    for (const interdit of ['ancien-sel', 'aaaa', 'cccc', 'salt', 'visitors', '203.0.113.9']) expect(brut).not.toContain(interdit);

    M = await serviceAvec(fichier);
    await M.loadMetrics();
    const { today } = M.metricsSnapshot() as { today: { visitors: number; humans: number } };
    expect(today).toMatchObject({ visitors: 3, humans: 2 });
  });
});
