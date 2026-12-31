// Signalements utilisateurs (« Signaler un problème » sur les pages d'outils).
// Durable : append-only JSONL dans data/reports.jsonl. Cache mémoire borné pour le dashboard.
// Aucune donnée personnelle stockée (ni IP ni user-agent) — privacy-first.
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/env.js';

export interface Report {
  t: number; // timestamp ms
  toolId: string;
  toolName?: string;
  message?: string;
  locale?: string;
  path?: string;
}

// Chemin configurable (REPORTS_FILE) : en dur, la suite de tests ecrivait dans les
// vraies donnees du poste de developpement.
const FILE = config.metrics.reportsFile;
const DATA_DIR = path.dirname(FILE);
const MEM_MAX = 80; // nb de signalements récents gardés en mémoire (dashboard)

let recent: Report[] = [];
let total = 0;

/** Recharge les derniers signalements depuis le fichier (au boot). */
export async function loadReports(): Promise<void> {
  try {
    const content = await readFile(FILE, 'utf8');
    const lines = content.split('\n').filter((l) => l.trim());
    total = lines.length;
    recent = lines
      .slice(-MEM_MAX)
      .map((l) => {
        try {
          return JSON.parse(l) as Report;
        } catch {
          return null;
        }
      })
      .filter((r): r is Report => r !== null);
  } catch {
    recent = [];
    total = 0;
  }
}

/** Enregistre un signalement : mémoire (borné) + append durable sur disque. */
export async function recordReport(input: Omit<Report, 't'>): Promise<Report> {
  const entry: Report = { t: Date.now(), ...input };
  recent.push(entry);
  if (recent.length > MEM_MAX) recent.shift();
  total += 1;
  try {
    await mkdir(DATA_DIR, { recursive: true });
    await appendFile(FILE, JSON.stringify(entry) + '\n', 'utf8');
  } catch {
    /* best-effort : si l'écriture disque échoue, le cache mémoire garde le signalement */
  }
  return entry;
}

/**
 * Plafond de lecture de l'historique complet. Le fichier est append-only et rien ne le
 * purge : sans borne, un dashboard ouvert sur un fichier devenu enorme le lirait
 * entierement a chaque ouverture. 2000 entrees couvrent des annees a ce rythme.
 */
const LECTURE_MAX = 2000;

/**
 * Vrai si l'entree vient d'un appel DIRECT a l'API et non du formulaire du site.
 *
 * Le formulaire (public/app.js) envoie toujours `path: location.pathname`, qui ne peut
 * pas etre vide, et `locale`. Un POST direct sur /api/report n'a besoin que de `toolId`.
 * L'absence de `path` identifie donc une sonde sans se tromper.
 *
 * On ne s'appuie PAS sur une liste d'outils connus : elle deviendrait fausse au premier
 * outil ajoute, et masquerait alors de VRAIS signalements — l'echec le plus couteux ici.
 */
export function estSonde(r: Report): boolean {
  return !r.path;
}

/**
 * Historique COMPLET, relu depuis le disque. Sert la vue « tous les signalements » du
 * dashboard, sans passer par le cache memoire (borne a MEM_MAX pour le temps reel).
 *
 * `tronque` dit franchement si le plafond a coupe : mieux vaut l'afficher que laisser
 * croire qu'on voit tout.
 */
export async function allReports(): Promise<{
  items: Array<Report & { sonde?: true }>; total: number; tronque: boolean;
}> {
  try {
    const content = await readFile(FILE, 'utf8');
    const lines = content.split('\n').filter((l) => l.trim());
    const tronque = lines.length > LECTURE_MAX;
    const items = lines
      .slice(-LECTURE_MAX)
      .map((l) => {
        try {
          return JSON.parse(l) as Report;
        } catch {
          return null;
        }
      })
      .filter((r): r is Report => r !== null)
      .reverse()
      .map((r) => (estSonde(r) ? { ...r, sonde: true as const } : r));
    // Pas de comptes ici : le front doit de toute facon parcourir `items` pour filtrer,
    // et des totaux calcules sur la tranche TRONQUEE a cote d'un `total` qui porte sur le
    // fichier entier ne peuvent que se contredire.
    return { items, total: lines.length, tronque };
  } catch {
    return { items: [], total: 0, tronque: false };
  }
}

/** Vue pour le dashboard : signalements récents (plus récent d'abord) + total. */
export function reportsSnapshot(): { recent: Report[]; total: number } {
  return { recent: [...recent].reverse(), total };
}
