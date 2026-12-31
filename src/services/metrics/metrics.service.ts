import { createHash, randomBytes } from 'node:crypto';
import { mkdir, open, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/env.js';
import { heavyStats } from '../../utils/concurrency.js';

/**
 * Métriques d'usage en mémoire, avec sauvegarde JSON périodique (survit aux redémarrages).
 * Aucune IP n'est conservée. Les visiteurs uniques sont comptés avec une empreinte salée ; le
 * sel et les empreintes restent en mémoire et disparaissent chaque jour. Sur le disque, seuls
 * des compteurs : avec le sel, une empreinte d'IPv4 se retrouve en essayant toutes les adresses.
 */

const RECENT_MAX = 120;
/**
 * Cle employee quand Fastify n'a associe AUCUNE route a la requete.
 *
 * C'est le cas des 404 : URL inventee, scan de vulnerabilites, chemin mal tape. On garde
 * un jeton FIXE plutot que l'URL demandee — le nombre de 404 reste connu (`byStatus`),
 * mais aucune chaine fournie par le client n'entre plus dans les compteurs persistes.
 * Mesure : sur 17 requetes types, `/cette-page-nexiste-pas` et `/wp-login.php` arrivent
 * tous deux avec un motif `undefined`.
 */
export const SANS_MOTIF = '(sans motif)';

/**
 * Motif du plugin de fichiers statiques. @fastify/static est monte sur un joker, donc
 * TOUS les CSS, polices, images et le manifeste arrivent sous cette meme cle — mesure
 * faite : /app.js, /assets/app.css, /fonts/archivo-var.woff2 et /og.png renvoient `/*`.
 * Sans garde explicite, une page d'outil compterait 7 pages vues au lieu d'une.
 */
const MOTIF_STATIQUE = '/*';

/**
 * Issue d'un traitement, par outil.
 *
 * `{ok, ko}` melangeait quatre situations qui appellent quatre decisions opposees :
 * un fichier refuse parce que l'utilisateur s'est trompe ne demande RIEN, un plantage
 * serveur demande un correctif, une file saturee demande de la capacite, et un refus
 * anti-abus demande peut-etre d'assouplir un plafond. Vingt-six « echecs » sur un outil
 * ne disaient donc rien de ce qu'il fallait en faire.
 */
interface StatsOutil {
  /** Traitement rendu (statut < 400). */
  ok: number;
  /** Cote UTILISATEUR : 4xx hors 429 — fichier invalide, format non pris en charge, trop gros. */
  u: number;
  /** Cote SERVEUR : 5xx hors 503 — c'est un defaut de notre cote, il appelle un correctif. */
  s: number;
  /** Surcharge : 503 — file pleine ou delai d'attente depasse. Question de capacite. */
  q: number;
  /** Refuse par l'anti-abus : 429. */
  r: number;
  /** Heritage : echecs enregistres AVANT cette taxonomie, indemelables apres coup. */
  ko?: number;
}

/** Langues suivies. Cardinalite FIXE : six cles, jamais une de plus. */
const LANGUES = ['fr', 'en', 'es', 'ar', 'zh', 'tr'] as const;

const VISITORS_CAP = 100_000;
const DAILY_KEEP_DAYS = 30;

interface DayBucket {
  requests: number;
  treatments: number;
  salt: string;
  // Empreintes du jour, en mémoire seulement : elles servent à ne pas compter deux fois.
  visitors: Set<string>;
  humans: Set<string>;
  // Compteurs sauvegardés. Après un redémarrage, une personne déjà venue est recomptée.
  vCount: number;
  hCount: number;
}
interface Totals {
  requests: number;
  treatments: number;
  treatmentsOk: number;
  errors: number;
  serverErrors: number;
  rateLimited: number;
  humanRequests: number;
  botRequests: number;
}
interface RecentEvent {
  t: number;
  method: string;
  route: string;
  status: number;
  ms: number;
  tool: string | null;
}

const state = {
  startedAt: Date.now(),
  totals: { requests: 0, treatments: 0, treatmentsOk: 0, errors: 0, serverErrors: 0, rateLimited: 0, humanRequests: 0, botRequests: 0 } as Totals,
  byTool: new Map<string, StatsOutil>(),
  byStatus: new Map<string, number>(),
  daily: new Map<string, DayBucket>(),
  recent: [] as RecentEvent[],
  byPage: new Map<string, number>(),
  // Sources de trafic (clés FIXES, cardinalité bornée) : pages humaines uniquement.
  bySource: new Map<string, number>(),
  /**
   * Compteurs a CARDINALITE FIXE — leur borne est triviale, ils ne peuvent pas grossir.
   *
   * `byLocale`  : six cles. Repond a « quelles langues servent vraiment ? », donc a
   *               « la traduction en cinq langues valait-elle l'effort ? ».
   * `byHour`    : 24 entiers. Repond a « a quelle heure suis-je lu ? » — et distingue
   *               une audience humaine (creux nocturne) d'un trafic de robots (plat).
   * `statusHum` : statuts des requetes HUMAINES seulement. Le byStatus global melange
   *               les erreurs 404 des scanners aux vraies erreurs vues par des gens.
   * `assets`    : combien de fois la feuille de style et le script ont ete servis.
   *               C'est le SEUL indicateur d'humanite honnete accessible cote serveur :
   *               un vrai navigateur charge les ressources d'une page, la plupart des
   *               robots ne les demandent jamais. Le 304 dit le visiteur qui revient.
   */
  byLocale: new Map<string, number>(),
  byHour: new Array<number>(24).fill(0),
  statusHum: new Map<string, number>(),
  assets: { css: 0, js: 0, css304: 0, js304: 0 },
  // Appareils (clés FIXES desktop/tablet/mobile) : pages humaines uniquement.
  byDevice: new Map<string, number>(),
  dons: new Map<string, { don: number; infos: number; heart: number }>(),
  donTotals: { don: 0, infos: 0, heart: 0 },
  secCounts: new Map<string, number>(),
  secRecent: [] as Array<{ t: number; type: string; detail: string }>,
};

// --- Classification (toute la logique reste ici ; app.ts reste mince) ---

/** Détection de bots/crawlers/outils non-humains via l'User-Agent. */
const BOT_RE =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|python-requests|curl|wget|axios|go-http|node-fetch|httpclient|libwww|preview|monitor|uptime|lighthouse|pingdom|semrush|ahrefs|mj12|dotbot|petalbot|gptbot|ccbot|bytespider/;

function isBot(ua: string): boolean {
  return !ua || BOT_RE.test(ua.toLowerCase());
}

// Sources de trafic (Referer uniquement, pas d'UTM pour l'instant).
const SEARCH_RE = /google|bing|duckduckgo|yahoo|ecosia|qwant|brave|startpage|baidu|yandex/;
const SOCIAL_RE = /facebook|fb\.|instagram|t\.co|twitter|x\.com|linkedin|reddit|youtube|tiktok|mastodon|whatsapp|telegram|pinterest/;

/** Classe un référent dans un bucket FIXE (direct/internal/search/social/referral). */
function classifySource(referer: string): string {
  if (!referer) return 'direct';
  let host: string;
  try {
    host = new URL(referer).hostname.toLowerCase();
  } catch {
    return 'direct'; // référent non parsable → traité comme direct
  }
  if (!host) return 'direct';
  if (host === config.metrics.siteHost || host === `www.${config.metrics.siteHost}`) return 'internal';
  if (SEARCH_RE.test(host)) return 'search';
  if (SOCIAL_RE.test(host)) return 'social';
  return 'referral';
}

// Appareils (User-Agent, fait-main, 3 buckets).
const TABLET_RE = /ipad|tablet|playbook|silk|kindle|(android(?!.*mobi))/;
const MOBILE_RE = /mobi|iphone|ipod|android.*mobi|blackberry|windows phone|iemobile|opera mini/;

/** Classe l'appareil dans desktop/tablet/mobile depuis l'User-Agent. */
function classifyDevice(ua: string): string {
  const u = ua.toLowerCase();
  if (TABLET_RE.test(u)) return 'tablet';
  if (MOBILE_RE.test(u)) return 'mobile';
  return 'desktop';
}

/**
 * Cle du jour (AAAA-MM-JJ, UTC). Memoisee JUSQU'A MINUIT et non « a la minute » :
 * `dayKey()` est appele a chaque requete, mais construire un Date et formater une chaine
 * ISO pour retomber sur la meme valeur est du travail pur perte. Faire expirer le cache
 * exactement au changement de jour evite en prime le defaut d'une memoisation a duree
 * fixe, qui attribuerait au jour precedent les requetes de la premiere minute.
 */
let jourCache = { finMs: 0, cle: '' };
function dayKey(t?: number): string {
  if (t !== undefined) return new Date(t).toISOString().slice(0, 10);
  const maintenant = Date.now();
  if (maintenant < jourCache.finMs) return jourCache.cle;
  const cle = new Date(maintenant).toISOString().slice(0, 10);
  jourCache = { finMs: Date.parse(`${cle}T00:00:00Z`) + 86_400_000, cle };
  return cle;
}

function dayBucket(key: string): DayBucket {
  let b = state.daily.get(key);
  if (!b) {
    b = { requests: 0, treatments: 0, salt: randomBytes(16).toString('hex'), visitors: new Set(), humans: new Set(), vCount: 0, hCount: 0 };
    state.daily.set(key, b);
  }
  return b;
}

/**
 * Deduit l'outil depuis le MOTIF de route (POST /api/<cat>/<slug>) ; null sinon.
 *
 * L'ancienne version acceptait n'importe quel slug en `[a-z0-9-]+` sur l'URL BRUTE. Or
 * `byTool` n'a aucune borne de cardinalite : chaque faux slug poste creait donc une
 * entree permanente, persistee sur le disque et rechargee au demarrage suivant. C'etait
 * le seul trou de deni de service memoire encore ouvert dans ce module.
 *
 * Travailler sur le motif ferme le trou PAR CONSTRUCTION : un motif n'existe que s'il a
 * ete declare au serveur. Le nombre de cles possibles est donc exactement le nombre
 * d'endpoints d'outils declares, et une URL inventee arrive avec `SANS_MOTIF`.
 *
 * Le format `categorie:slug` est conserve tel quel : l'historique deja accumule reste
 * lisible et continue de s'incrementer sur les memes cles.
 */
function toolOf(method: string, route: string): string | null {
  if (method !== 'POST' || !route.startsWith('/api/')) return null;
  const reste = route.slice(5);
  // Un motif parametre (`:id`) ou joker ne designe pas un outil.
  if (reste.includes(':') || reste.includes('*')) return null;
  const i = reste.indexOf('/');
  if (i <= 0 || i === reste.length - 1) return null;
  return `${reste.slice(0, i)}:${reste.slice(i + 1)}`;
}

/**
 * Cardinalité maximale des pages distinctes suivies (anti-DoS mémoire / metrics.json).
 *
 * Doit rester AU-DESSUS du nombre réel de pages du site — 728 routes GET indexables
 * (6 langues × ~120 pages d'outils et de catégories, plus les pages légales) — sinon le
 * plafond amputerait le suivi légitime au lieu de ne borner que l'abus. 1200 laisse de la
 * marge pour de nouveaux outils tout en bornant le fichier à quelques dizaines de Ko.
 */
const PAGE_MAX = 1200;

/**
 * Part du plafond rechargée au démarrage. STRICTEMENT INFÉRIEURE à 1 : recharger exactement
 * PAGE_MAX entrées saturerait la borne dès le boot (le test d'admission est `size < PAGE_MAX`,
 * donc `1200 < 1200` = faux) et plus AUCUNE page nouvelle ne serait jamais suivie — exactement
 * le symptôme que cette troncature est censée éviter.
 */
const PAGE_RELOAD_RATIO = 0.8;

/**
 * Langue d'une page, deduite du MOTIF de route : `/en/...` -> en, la racine -> fr.
 * Sur un motif declare, le prefixe ne peut etre qu'une des six langues connues, donc
 * la cardinalite reste fixe sans avoir a valider quoi que ce soit.
 */
function localeOf(route: string): string {
  const m = /^\/([a-z]{2})(?:\/|$)/.exec(route);
  const l = m?.[1];
  return l && (LANGUES as readonly string[]).includes(l) ? l : 'fr';
}

/** Vrai pour une page HTML indexable (hors API, admin, assets, fichiers). */
function isPageRoute(route: string): boolean {
  // GARDE INDISPENSABLE depuis que la cle est un motif de route : tous les fichiers
  // statiques arrivent sous le meme joker `/*`. Sans elle, l'ouverture d'une page
  // d'outil compterait 7 pages vues — la page, plus ses 6 ressources.
  if (route === MOTIF_STATIQUE || route === SANS_MOTIF) return false;
  if (route.startsWith('/api') || route.startsWith('/admin') || route.startsWith('/assets') || route.startsWith('/fonts')) return false;
  if (route === '/app.js' || route === '/sitemap.xml' || route === '/robots.txt') return false;
  return !route.includes('.');
}

/** Enregistre une réponse HTTP (appelé par le hook onResponse). */
export function recordHttp(e: {
  method: string;
  route: string;
  status: number;
  ms: number;
  ip: string;
  ua?: string;
  referer?: string;
  /**
   * Ressource servie, quand c'en est une. Jeton BORNE calcule par l'appelant : la feuille
   * de style et le script arrivent tous deux sous le joker `/*`, on ne peut donc pas les
   * distinguer depuis le motif. Deux valeurs possibles, jamais une chaine du client.
   */
  asset?: 'css' | 'js';
}): void {
  const route = e.route;
  // On exclut l'admin (opérateur), le health (sondes) et le beacon de tracking des stats publiques.
  if (route.startsWith('/admin') || route === '/api/health' || route === '/api/track') return;
  // On exclut l'opérateur (IP configurée) de TOUS les compteurs.
  if (config.metrics.excludedIps.has(e.ip)) return;

  const ua = e.ua ?? '';
  const bot = isBot(ua);

  state.totals.requests += 1;
  if (bot) state.totals.botRequests += 1;
  else state.totals.humanRequests += 1;
  const sk = String(e.status);
  state.byStatus.set(sk, (state.byStatus.get(sk) ?? 0) + 1);
  if (e.status >= 500) state.totals.serverErrors += 1;
  if (e.status >= 400) state.totals.errors += 1;
  if (e.status === 429) {
    state.totals.rateLimited += 1;
    recordSecurity('rate-limit', `${e.method} ${route}`);
  }

  // Heure UTC : 24 cases, remplies pour tout le monde (l'ecart humains/robots se lit
  // en croisant avec statusHum).
  state.byHour[new Date().getUTCHours()] += 1;

  if (!bot) state.statusHum.set(sk, (state.statusHum.get(sk) ?? 0) + 1);

  if (e.asset) {
    const trois = e.status === 304;
    if (e.asset === 'css') { if (trois) state.assets.css304 += 1; else state.assets.css += 1; }
    else if (trois) state.assets.js304 += 1;
    else state.assets.js += 1;
  }

  const day = dayBucket(dayKey());
  day.requests += 1;
  if (e.ip && day.visitors.size < VISITORS_CAP) {
    const h = createHash('sha256').update(day.salt).update(e.ip).digest('hex').slice(0, 16);
    if (!day.visitors.has(h)) { day.visitors.add(h); day.vCount += 1; }
  }
  // Humains uniques (séparé des visiteurs) : IP+UA hashés, bots exclus.
  if (!bot && e.ip && day.humans.size < VISITORS_CAP) {
    const hh = createHash('sha256').update(day.salt).update(e.ip).update(ua).digest('hex').slice(0, 16);
    if (!day.humans.has(hh)) { day.humans.add(hh); day.hCount += 1; }
  }

  // Sources de trafic & appareils : uniquement les pages vues humaines (GET, OK).
  //
  // `< 300` et non `< 400` : le hook de canonicalisation repond 301 a tout chemin a slash
  // final, et `isPageRoute` accepte ces chemins. Une visite arrivant sur une URL a slash
  // final etait donc comptee DEUX fois — une pour le 301, une pour le 200 qui suit.
  // La ligne voisine qui
  // alimente `byPage` testait deja `< 300` : les deux panneaux ne comptaient pas la
  // meme chose, sans que rien ne l'indique.
  if (!bot && e.method === 'GET' && e.status < 300 && isPageRoute(route)) {
    const src = classifySource(e.referer ?? '');
    state.bySource.set(src, (state.bySource.get(src) ?? 0) + 1);
    const dev = classifyDevice(ua);
    state.byDevice.set(dev, (state.byDevice.get(dev) ?? 0) + 1);
    const loc = localeOf(route);
    state.byLocale.set(loc, (state.byLocale.get(loc) ?? 0) + 1);
  }

  const tool = toolOf(e.method, route);
  if (tool) {
    state.totals.treatments += 1;
    day.treatments += 1;
    const bt = state.byTool.get(tool) ?? { ok: 0, u: 0, s: 0, q: 0, r: 0 };
    // L'ordre compte : 429 et 503 sont des cas PARTICULIERS de 4xx et 5xx, et ils
    // appellent une decision differente. Les tester d'abord evite de les noyer.
    if (e.status < 400) { bt.ok += 1; state.totals.treatmentsOk += 1; }
    else if (e.status === 429) bt.r += 1;
    else if (e.status === 503) bt.q += 1;
    else if (e.status >= 500) bt.s += 1;
    else bt.u += 1;
    state.byTool.set(tool, bt);
  }

  // `< 300` et non `< 400` : le hook de canonicalisation (app.ts) répond 301 à TOUT chemin
  // finissant par « / » ou reçu sur www.*, chemin entièrement libre — et ces redirections
  // échappent au rate-limit (celui-ci pose un hook de ROUTE, or `hookIterator` s'arrête dès
  // que la réponse est envoyée). Chaque URL inventée créait donc une entrée permanente.
  // Mesuré : 2 000 chemins → +36,5 Mo de heap et metrics.json à 15,1 Mo, rechargé tel quel
  // au démarrage suivant (empoisonnement persistant).
  // `!bot` : sans ce filtre, « Pages les plus vues » classait surtout ce que les robots
  // explorent — or ils font l'essentiel des requetes. Le panneau
  // repond a « qu'est-ce que les GENS consultent », pas a « que crawle Googlebot ».
  if (!bot && e.method === 'GET' && e.status < 300 && isPageRoute(route)) {
    // Borne de cardinalité, même principe que DON_CAUSES_MAX : une page NOUVELLE au-delà du
    // plafond est ignorée ; les pages déjà connues continuent d'incrémenter.
    if (state.byPage.has(route) || state.byPage.size < PAGE_MAX) {
      state.byPage.set(route, (state.byPage.get(route) ?? 0) + 1);
    }
  }

  state.recent.push({ t: Date.now(), method: e.method, route, status: e.status, ms: Math.round(e.ms), tool });
  if (state.recent.length > RECENT_MAX) state.recent.shift();
}

const SEC_RECENT_MAX = 80;
const DON_KINDS = new Set(['don', 'infos', 'heart']);
/** Cardinalité maximale des « causes » distinctes (anti-DoS mémoire / metrics.json). */
const DON_CAUSES_MAX = 100;

/** Enregistre un clic « don » remonté par le front (beacon /api/track). Aucune donnée personnelle. */
export function recordDonEvent(kind: string, cause: string): void {
  if (!DON_KINDS.has(kind)) return;
  const c = (cause || '_').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || '_';
  // Les causes légitimes sont une petite liste fixe (palestine, soudan, rdc, ukraine, _…).
  // On borne la cardinalité : une cause NOUVELLE au-delà de 100 distinctes est ignorée
  // (anti-DoS mémoire / metrics.json) ; les causes déjà connues continuent d'incrémenter.
  if (!state.dons.has(c) && state.dons.size >= DON_CAUSES_MAX) return;
  const d = state.dons.get(c) ?? { don: 0, infos: 0, heart: 0 };
  (d as Record<string, number>)[kind] += 1;
  state.dons.set(c, d);
  (state.donTotals as Record<string, number>)[kind] += 1;
}

/** Enregistre un événement de sécurité (rate-limit, SSRF, login admin, géo). */
export function recordSecurity(type: string, detail = ''): void {
  state.secCounts.set(type, (state.secCounts.get(type) ?? 0) + 1);
  state.secRecent.push({ t: Date.now(), type, detail: String(detail).slice(0, 80) });
  if (state.secRecent.length > SEC_RECENT_MAX) state.secRecent.shift();
}

/** Instantané sérialisable pour le dashboard / SSE. */
export function metricsSnapshot(): Record<string, unknown> {
  const today = state.daily.get(dayKey());
  /**
   * Serie quotidienne envoyee au tableau de bord.
   *
   * 30 jours et non 7 : sur un site peu frequente, une semaine ne
   * montre que du bruit. `DAILY_KEEP_DAYS` en conserve 30, autant les servir tous.
   *
   * `visitors` compte toutes les adresses, robots compris ; `humans` approche le nombre de
   * vraies personnes.
   */
  const serie: Array<{
    date: string; requests: number; treatments: number; visitors: number; humans: number;
  }> = [];
  for (let i = 29; i >= 0; i -= 1) {
    const key = dayKey(Date.now() - i * 86_400_000);
    const b = state.daily.get(key);
    serie.push({
      date: key,
      requests: b?.requests ?? 0,
      treatments: b?.treatments ?? 0,
      visitors: b?.vCount ?? 0,
      humans: b?.hCount ?? 0,
    });
  }
  const mem = process.memoryUsage();
  return {
    generatedAt: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    totals: { ...state.totals },
    today: {
      requests: today?.requests ?? 0,
      treatments: today?.treatments ?? 0,
      visitors: today?.vCount ?? 0,
      humans: today?.hCount ?? 0,
    },
    /** 30 derniers jours. `last7days` reste le nom du champ : le front l'utilise. */
    last7days: serie,
    sources: Object.fromEntries(state.bySource),
    devices: Object.fromEntries(state.byDevice),
    humans: { total: state.totals.humanRequests, bots: state.totals.botRequests },
    byTool: [...state.byTool.entries()]
      .map(([tool, v]) => ({ tool, ...v, echecs: v.u + v.s + v.q + v.r + (v.ko ?? 0) }))
      .sort((a, b) => b.ok + b.echecs - (a.ok + a.echecs))
      .slice(0, 40),
    locales: Object.fromEntries(state.byLocale),
    hours: [...state.byHour],
    statusHumains: Object.fromEntries([...state.statusHum.entries()].sort()),
    assets: { ...state.assets },
    byStatus: Object.fromEntries([...state.byStatus.entries()].sort()),
    queue: heavyStats(),
    persistence: persistenceHealth(),
    system: { rssMb: Math.round(mem.rss / 1_048_576), heapUsedMb: Math.round(mem.heapUsed / 1_048_576) },
    topPages: [...state.byPage.entries()]
      .map(([page, views]) => ({ page, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 12),
    // Nombre de pages DISTINCTES suivies, plafonné à PAGE_MAX. Exposé parce que `topPages` est
    // tronqué à 12 : sans ce compteur, la borne de cardinalité n'est ni observable au dashboard
    // ni vérifiable par un test.
    pagesTracked: state.byPage.size,
    dons: {
      totals: { ...state.donTotals },
      byCause: [...state.dons.entries()]
        .map(([cause, v]) => ({ cause, ...v, total: v.don + v.infos + v.heart }))
        .sort((a, b) => b.total - a.total),
    },
    security: {
      counts: Object.fromEntries(state.secCounts),
      recent: [...state.secRecent].reverse().slice(0, 50),
    },
    recent: [...state.recent].reverse(),
  };
}

function pruneDaily(): void {
  const keys = [...state.daily.keys()].sort();
  while (keys.length > DAILY_KEEP_DAYS) {
    const k = keys.shift();
    if (k) state.daily.delete(k);
  }
  // La journée finie, le sel et les empreintes sont effacés : plus rien ne relie un compteur à
  // une adresse.
  const aujourdhui = dayKey();
  for (const [k, b] of state.daily) {
    if (k === aujourdhui || b.salt === '') continue;
    b.salt = '';
    b.visitors = new Set();
    b.humans = new Set();
  }
}

/** Recharge les compteurs depuis le fichier JSON (au boot). */
export async function loadMetrics(): Promise<void> {
  try {
    const data = JSON.parse(await readFile(config.metrics.file, 'utf8')) as Record<string, any>;
    if (data.totals) Object.assign(state.totals, data.totals);
    // Migration : les fichiers ecrits avant la taxonomie ne portent que {ok, ko}. On ne
    // peut pas demeler un `ko` apres coup — on le conserve tel quel dans un champ dedie
    // plutot que de le jeter ou de l'attribuer arbitrairement a une categorie.
    if (data.byTool) {
      for (const [k, v] of Object.entries(data.byTool)) {
        const o = v as Partial<StatsOutil>;
        const migre: StatsOutil = {
          ok: o.ok ?? 0, u: o.u ?? 0, s: o.s ?? 0, q: o.q ?? 0, r: o.r ?? 0,
        };
        if (o.ko) migre.ko = o.ko;
        state.byTool.set(k, migre);
      }
    }
    if (data.byLocale) for (const [k, v] of Object.entries(data.byLocale)) state.byLocale.set(k, v as number);
    if (Array.isArray(data.byHour)) {
      for (let i = 0; i < 24; i += 1) state.byHour[i] = Number(data.byHour[i]) || 0;
    }
    if (data.statusHum) for (const [k, v] of Object.entries(data.statusHum)) state.statusHum.set(k, v as number);
    if (data.assets) Object.assign(state.assets, data.assets);
    if (data.byStatus) for (const [k, v] of Object.entries(data.byStatus)) state.byStatus.set(k, v as number);
    // Le fichier a pu être écrit AVANT l'introduction du plafond — et c'est même le cas
    // attendu, puisque c'est précisément la croissance non bornée qui a motivé le correctif.
    // Sans cette troncature, la borne serait franchie dès le démarrage et plus aucune page
    // nouvelle ne serait jamais suivie. On garde les PAGE_MAX plus consultées.
    if (data.byPage) {
      const top = Object.entries(data.byPage as Record<string, number>)
        .sort((a, b) => b[1] - a[1])
        .slice(0, Math.floor(PAGE_MAX * PAGE_RELOAD_RATIO));
      for (const [k, v] of top) state.byPage.set(k, v);
    }
    if (data.bySource) for (const [k, v] of Object.entries(data.bySource)) state.bySource.set(k, v as number);
    if (data.byDevice) for (const [k, v] of Object.entries(data.byDevice)) state.byDevice.set(k, v as number);
    if (data.dons) for (const [k, v] of Object.entries(data.dons)) state.dons.set(k, v as { don: number; infos: number; heart: number });
    if (data.donTotals) Object.assign(state.donTotals, data.donTotals);
    if (data.secCounts) for (const [k, v] of Object.entries(data.secCounts)) state.secCounts.set(k, v as number);
    if (data.daily) {
      for (const [k, v] of Object.entries(data.daily as Record<string, any>)) {
        // Un ancien fichier peut contenir le sel et les empreintes : on n'en garde que le nombre.
        const compte = (n: unknown, liste: unknown): number => (
          typeof n === 'number' ? n : Array.isArray(liste) ? liste.length : 0
        );
        state.daily.set(k, {
          requests: v.requests ?? 0,
          treatments: v.treatments ?? 0,
          salt: randomBytes(16).toString('hex'),
          visitors: new Set(),
          humans: new Set(),
          vCount: compte(v.vCount, v.visitors),
          hCount: compte(v.hCount, v.humans),
        });
      }
    }
    pruneDaily();
  } catch (err) {
    // Fichier absent au premier demarrage = normal, on repart de zero sans bruit.
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return;

    // TOUT LE RESTE est une anomalie : JSON invalide, permission, disque. On MET LE FICHIER
    // DE COTE et on GELE l'ecriture. Avant ce garde-fou, on repartait de zero puis le flush
    // suivant ecrasait le fichier 30 secondes plus tard : tout l'historique
    // disparaissait, sans aucune copie de secours.
    persistance.derniereErreur = err instanceof Error ? err.message : String(err);
    const mis = `${config.metrics.file}.corrompu-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    try {
      await rename(config.metrics.file, mis);
      persistance.fichierCorrompu = mis;
      // ON NE GELE PAS ICI. Le fichier illisible porte desormais un autre nom : le chemin
      // de destination est libre, ecrire ne detruit plus rien. Geler quand meme serait
      // pire que le mal — on accumulerait tout en memoire pendant des jours pour tout
      // perdre au redemarrage suivant, exactement la perte que ce garde-fou doit eviter.
      console.error(
        '[metrics] fichier illisible (' + persistance.derniereErreur + ') mis de cote : ' + mis
        + ' — les compteurs repartent de zero, mais la sauvegarde CONTINUE de fonctionner.',
      );
    } catch (err2) {
      // Seul cas ou le gel se justifie : le renommage a echoue, donc le fichier illisible
      // est TOUJOURS a sa place et l'ecraser detruirait la seule copie restante.
      persistance.gele = true;
      console.error(
        '[metrics] FICHIER ILLISIBLE : ' + persistance.derniereErreur
        + ' | mise de cote IMPOSSIBLE (' + (err2 instanceof Error ? err2.message : String(err2)) + ')'
        + ' | ECRITURE GELEE : plus rien ne sera sauvegarde. Traitez le fichier a la main,'
        + ' puis REDEMARREZ le service : le gel est en memoire, il ne se leve pas tout seul'
        + ' et supprimer le fichier ne suffit pas.',
      );
    }
  }
}

/**
 * Remplace `fichier` par `contenu` sans jamais laisser une version vide ou tronquée.
 *
 * Le renommage seul ne suffit pas. Le système enregistre le nouveau nom et la taille AVANT
 * le contenu, qui reste en mémoire quelques secondes : si la machine tombe entre les deux, on
 * retrouve un fichier de la bonne taille rempli d'octets nuls.
 * `sync()` attend que le contenu soit sur le
 * disque : une coupure laisse alors l'ancienne version ou la nouvelle, toujours entière.
 */
async function remplacerFichier(fichier: string, contenu: string): Promise<void> {
  const tmp = `${fichier}.tmp`;
  const poignee = await open(tmp, 'w');
  try {
    await poignee.writeFile(contenu);
    await poignee.sync();
  } finally {
    await poignee.close();
  }
  await rename(tmp, fichier);
}

/** Écriture en cours, et celle qui partira juste après. Jamais plus de deux. */
let enCours: Promise<void> | null = null;
let suivante: Promise<void> | null = null;

/**
 * Écrit l'état dans le fichier JSON. Au retour, tout ce qui était compté au moment de l'appel
 * est sur le disque.
 *
 * UNE SEULE ÉCRITURE À LA FOIS : le nom temporaire est fixe, deux écritures simultanées se le
 * volaient. Quand le disque restait bloqué quelques minutes, celles du minuteur s'empilaient
 * puis échouaient en série. Les appels reçus
 * pendant une écriture partagent donc la suivante, qui photographiera l'état à son départ. Se
 * contenter de celle en cours perdrait, à l'arrêt du serveur, ce qui a été compté depuis.
 */
export function flushMetrics(): Promise<void> {
  if (!enCours) {
    enCours = ecrireEtat().finally(() => { enCours = null; });
    return enCours;
  }
  suivante ??= enCours.catch(() => {}).then(() => {
    suivante = null;
    return flushMetrics();
  });
  return suivante;
}

async function ecrireEtat(): Promise<void> {
  pruneDaily();
  if (persistance.gele) return;
  const data = {
    totals: state.totals,
    byTool: Object.fromEntries(state.byTool),
    byStatus: Object.fromEntries(state.byStatus),
    byPage: Object.fromEntries(state.byPage),
    bySource: Object.fromEntries(state.bySource),
    byLocale: Object.fromEntries(state.byLocale),
    byHour: [...state.byHour],
    statusHum: Object.fromEntries(state.statusHum),
    assets: { ...state.assets },
    byDevice: Object.fromEntries(state.byDevice),
    dons: Object.fromEntries(state.dons),
    donTotals: state.donTotals,
    secCounts: Object.fromEntries(state.secCounts),
    daily: Object.fromEntries(
      [...state.daily.entries()].map(([k, v]) => [k, {
        requests: v.requests, treatments: v.treatments, vCount: v.vCount, hCount: v.hCount,
      }]),
    ),
    savedAt: new Date().toISOString(),
  };
  try {
    await mkdir(path.dirname(config.metrics.file), { recursive: true });
    await remplacerFichier(config.metrics.file, JSON.stringify(data));
    if (persistance.echecs > 0) {
      console.warn(`[metrics] ecriture retablie apres ${persistance.echecs} echec(s).`);
    }
    persistance.echecs = 0;
    persistance.derniereErreur = '';
    persistance.dernierSucces = Date.now();
  } catch (err) {
    persistance.echecs += 1;
    persistance.derniereErreur = err instanceof Error ? err.message : String(err);
    // Logue le premier echec, puis toutes les 20 tentatives : visible sans noyer le journal.
    if (persistance.echecs === 1 || persistance.echecs % 20 === 0) {
      console.error(
        `[metrics] ECHEC D'ECRITURE (${persistance.echecs} consecutifs) : ${persistance.derniereErreur}`
        + ' — les compteurs continuent en memoire mais NE SONT PLUS SAUVEGARDES.',
      );
    }
    throw err;
  }
}

/**
 * Sante de la persistance. Sans ces compteurs, une panne d'ecriture est INVISIBLE :
 * les compteurs memoire restent justes, le tableau de bord reste vert, et l'on ne
 * decouvre la perte qu'au redemarrage suivant.
 */
const persistance = {
  /** Nombre d'echecs d'ecriture consecutifs. Remis a zero par une ecriture reussie. */
  echecs: 0,
  /** Message de la derniere erreur d'ecriture, pour l'afficher tel quel. */
  derniereErreur: '' as string,
  /** Horodatage de la derniere ecriture REUSSIE. */
  dernierSucces: 0,
  /**
   * Vrai si le fichier trouve au demarrage etait illisible. Dans ce cas on REFUSE
   * d'ecrire : ecraser un fichier corrompu detruirait la seule copie restante.
   * Se leve en renommant ou en supprimant le fichier mis de cote.
   */
  gele: false,
  /** Chemin du fichier mis de cote, s'il y en a un. */
  fichierCorrompu: '' as string,
};

/** Vue de l'etat de persistance, pour le tableau de bord. */
export function persistenceHealth(): {
  echecs: number; derniereErreur: string; dernierSucces: number; gele: boolean; fichierCorrompu: string;
} {
  return { ...persistance };
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startMetricsFlush(): void {
  if (timer) return;
  // Le catch reste, mais il n'avale plus rien : flushMetrics journalise et incremente
  // persistance.echecs AVANT de relancer. Ici on empeche seulement un rejet non gere.
  timer = setInterval(() => void flushMetrics().catch(() => {}), config.metrics.flushMs);
  if (typeof timer.unref === 'function') timer.unref();
}
export function stopMetricsFlush(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
