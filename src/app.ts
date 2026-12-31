import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import Fastify, {
  type FastifyInstance,
  type FastifyError,
  type FastifyRequest,
  type FastifyReply,
} from 'fastify';
import fastifyStatic from '@fastify/static';
import { config } from './config/env.js';
import securityPlugin from './plugins/security.js';
import uploadPlugin from './plugins/upload.js';
import registerRoutes from './routes/index.js';
import { recordHttp, SANS_MOTIF } from './services/metrics/metrics.service.js';
import { render404 } from './routes/pages.routes.js';
import { AppError } from './utils/errors.js';

// Sel par-process : on hache l'IP client dans les logs (jamais d'IP en clair — cohérent privacy-first).
const LOG_IP_SALT = randomBytes(16).toString('hex');
const hashIp = (ip?: string): string | undefined =>
  ip ? createHash('sha256').update(LOG_IP_SALT).update(ip).digest('hex').slice(0, 16) : ip;
const logSerializers = {
  req(req: FastifyRequest) {
    return { method: req.method, url: req.url, hostname: req.hostname, remoteAddress: hashIp(req.ip) };
  },
};

/** Sans expression régulière : `/\/+$/` devient très lente sur des milliers de barres. */
function sansBarreFinale(chemin: string): string {
  let fin = chemin.length;
  while (fin > 0 && chemin[fin - 1] === '/') fin -= 1;
  return chemin.slice(0, fin);
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    // Nginx tourne en local (127.0.0.1) et ajoute l'IP réelle du client en queue
    // de X-Forwarded-For. En ne faisant confiance qu'au loopback, req.ip retient
    // cette dernière entrée (l'IP réelle) au lieu de la valeur de gauche
    // contrôlable par l'attaquant → empêche le spoofing d'IP (rate-limit, géo, logs).
    trustProxy: 'loopback',
    bodyLimit: config.limits.maxFileSizeBytes,
    // Bornes anti-hang : généreuses pour ne pas casser un gros upload sur lien lent ni une
    // conversion LibreOffice/OCR (jusqu'à ~120 s côté exec), mais évitent les connexions
    // suspendues indéfiniment qui épuisent les ressources du serveur.
    requestTimeout: 600_000, // 10 min
    keepAliveTimeout: 72_000, // 72 s (> 60 s côté Nginx, évite les resets prématurés)
    logger:
      config.env === 'test'
        ? false
        : config.isProd
          ? { level: 'info', serializers: logSerializers }
          : {
              level: 'debug',
              serializers: logSerializers,
              transport: {
                target: 'pino-pretty',
                options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
              },
            },
  });

  // --- Gestion centralisée des erreurs ---
  // IMPORTANT : définie AVANT l'enregistrement des routes, afin d'être héritée
  // par les contextes encapsulés (/api/pdf, /api/image). Sinon ces sous-contextes
  // retombent sur le handler d'erreur par défaut de Fastify.
  app.setErrorHandler((error: FastifyError, req: FastifyRequest, reply: FastifyReply) => {
    const statusCode =
      error instanceof AppError
        ? error.statusCode
        : typeof error.statusCode === 'number'
          ? error.statusCode
          : 500;

    if (statusCode >= 500) {
      req.log.error(error);
    } else {
      // Après « : », certains messages citent le nom du fichier : il ne va pas dans les journaux.
      req.log.warn({ err: error.message.split(/\s:\s/)[0] }, 'Requête rejetée');
    }

    reply.status(statusCode).send({
      error: true,
      statusCode,
      // Le 503 échappe au masquage. Il ne révèle rien du serveur — c'est notre file
      // d'attente qui est pleine — et son message dit au visiteur la seule chose utile :
      // réessayer dans un instant. Masqué en « Erreur interne du serveur. », il l'envoyait
      // au contraire croire à une panne et abandonner. La distinction devient nécessaire
      // maintenant que vingt traitements image passent par cette file.
      message:
        statusCode >= 500 && statusCode !== 503 && config.isProd
          ? 'Erreur interne du serveur.'
          : error.message,
    });
  });

  // --- Canonicalisation (niveau applicatif, sans modif Nginx) ---
  // Pour GET/HEAD uniquement et hors /api/* (et hors /sitemap.xml) :
  //   1. Host commençant par « www. » → 301 vers l'apex (https://pourlepeuple.fr).
  //   2. Chemin se terminant par « / » (longueur > 1) → 301 sans slash final.
  // La query string est préservée dans les deux cas.
  app.addHook('onRequest', async (req, reply) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return;
    const rawUrl = req.url; // inclut éventuellement « ?query »
    const qIdx = rawUrl.indexOf('?');
    const pathname = qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx);
    const query = qIdx === -1 ? '' : rawUrl.slice(qIdx); // « ?... » inclus

    // REDIRECTION OUVERTE — le défaut le plus discret de ce bloc.
    //
    // Un chemin commençant par deux barres obliques devient, une fois recopié dans l'en-tête
    // `Location`, une URL PROTOCOLE-RELATIVE : le navigateur y lit un NOM DE DOMAINE, pas un
    // chemin. Mesuré : « //example.org/ » répondait
    // « 301 Location: //example.org », c'est-à-dire une redirection vers le site de n'importe
    // qui — de quoi faire passer un lien d'hameçonnage pour un lien de pourlepeuple.fr.
    //
    // La barre oblique INVERSE compte aussi : les navigateurs la normalisent en barre normale,
    // si bien que « /\evil.tld/ » aboutissait au même résultat. On ramène donc toute suite de
    // barres initiales, dans un sens comme dans l'autre, à une seule.
    const chemin = pathname.replace(/^[/\\]+/, '/');
    // Un chemin qui ne commence pas par « / » n'est pas un chemin : c'est une cible de requête
    // en forme absolue (« http://evil.tld/ »), que l'on ne recopie jamais dans `Location`.
    if (!chemin.startsWith('/')) return;
    if (chemin.startsWith('/api') || chemin === '/sitemap.xml') return;

    const host = (req.headers.host ?? '').toLowerCase();

    // 1. www → apex
    // NB : Fastify v5 a inversé la signature → redirect(url, code).
    if (host.startsWith('www.')) {
      return reply.redirect(`https://pourlepeuple.fr${chemin}${query}`, 301);
    }

    // 2. barres initiales superflues → forme canonique
    if (chemin !== pathname) {
      return reply.redirect(`${sansBarreFinale(chemin) || '/'}${query}`, 301);
    }

    // 3. slash final → sans slash (sauf la racine « / »)
    if (chemin.length > 1 && chemin.endsWith('/')) {
      const trimmed = sansBarreFinale(chemin) || '/';
      return reply.redirect(`${trimmed}${query}`, 301);
    }
  });

  // Métriques d'usage : on enregistre chaque réponse (hors admin/health).
  app.addHook('onResponse', async (req, reply) => {
    recordHttp({
      method: req.method,
      // Le MOTIF de route Fastify, et NON l'URL brute du client.
      //
      // `req.url` laissait l'exterieur choisir les cles de nos compteurs. Le motif, lui,
      // n'existe que s'il a ete declare : 845 routes au total, la cardinalite est donc
      // bornee par construction, et plus aucune chaine fournie par le client n'est
      // persistee. Mesure : les fichiers statiques arrivent sous `/*`, les URL
      // inexistantes sous `undefined` — les scans de vulnerabilites disparaissent
      // d'eux-memes des compteurs de pages, sans regle a maintenir.
      route: req.routeOptions?.url ?? SANS_MOTIF,
      status: reply.statusCode,
      ms: reply.elapsedTime ?? 0,
      ip: req.ip,
      ua: req.headers['user-agent'] ?? '',
      referer: (req.headers.referer ?? (req.headers.referrer as string) ?? ''),
      // Jeton BORNE : deux valeurs possibles. La feuille de style et le script arrivent
      // tous deux sous le joker `/*`, impossible de les distinguer depuis le motif — et
      // c'est le seul endroit ou l'URL brute reste necessaire. On ne la transmet pas :
      // on la reduit ici a un jeton fixe.
      asset: req.url === '/app.js' ? 'js' : req.url.startsWith('/assets/app.css') ? 'css' : undefined,
    });
  });

  // --- Plugins transverses ---
  await app.register(securityPlugin);
  await app.register(uploadPlugin);

  /**
   * Le 404 est plafonné COMME UNE ROUTE, et il faut le demander explicitement.
   *
   * `@fastify/rate-limit` ne pose pas de hook global : il s'accroche par `onRoute` et ajoute
   * son contrôle au `onRequest` de CHAQUE route déclarée. Or Fastify construit le contexte du
   * 404 à partir des seuls hooks d'INSTANCE — les hooks de route n'y figurent pas. Une requête
   * qui ne correspond à aucune route échappait donc entièrement au plafond.
   *
   * Le cas GET le masquait : `@fastify/static` déclare `/*`, si bien qu'un GET vers un chemin
   * inexistant matche quand même une vraie route et voit passer le hook. Mais aucune route
   * n'existe pour les autres méthodes hors `/api` et `/admin`. Mesuré
   * après le correctif de l'exemption par extension :
   *
   *     GET  /inexistant.png   plafonné dès la 201ᵉ requête
   *     POST /inexistant       260 sur 260 passent — 9 291 octets chacune, JAMAIS plafonné
   *
   * Le contournement avait donc simplement changé de méthode. La liste d'exemption
   * s'applique ici comme ailleurs : un vrai fichier reste exempt, un chemin inventé est compté.
   */
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, (req, reply) => {
    // Navigateur (page HTML) → 404 stylé ; API / assets → 404 JSON.
    const wantsHtml = (req.headers.accept ?? '').includes('text/html') && !req.url.startsWith('/api/');
    if (wantsHtml) {
      const loc = /^\/en(\/|$)/.test(req.url) ? 'en' : /^\/es(\/|$)/.test(req.url) ? 'es' : /^\/ar(\/|$)/.test(req.url) ? 'ar' : /^\/zh(\/|$)/.test(req.url) ? 'zh' : /^\/tr(\/|$)/.test(req.url) ? 'tr' : 'fr';
      return reply.status(404).type('text/html; charset=utf-8').send(render404(loc));
    }
    return reply.status(404).send({
      error: true,
      statusCode: 404,
      message: `Route introuvable : ${req.method} ${req.url}`,
    });
  });


  // --- Fichiers statiques (app.js, assets/*) ---
  // index:false → la racine "/" et les pages outils sont rendues côté serveur
  // (voir routes/pages.routes) pour le SEO ; static ne sert que les assets.
  await app.register(fastifyStatic, {
    root: path.join(process.cwd(), 'public'),
    prefix: '/',
    index: false,
    // On gère TOUT le Cache-Control via setHeaders : si on laissait l'option `maxAge`,
    // @fastify/static l'appliquerait APRÈS setHeaders et écraserait l'override immutable.
    // /app.js et /assets/app.css ne sont pas content-hashés → TTL modéré (1 h, revalidable).
    // /vendor, /fonts et les icônes/og sont stables → 30 jours immuables.
    // Le HTML rendu serveur n'est PAS servi ici (voir pages.routes) → non mis en cache.
    cacheControl: false,
    // @fastify/static v10 passe la RÉPONSE FASTIFY à ce rappel, là où la v9 passait la
    // réponse HTTP brute. D'où `reply.header(...)` et non `res.setHeader(...)` : c'est la
    // seule rupture de la montée de version, et le typage l'a attrapée à la compilation.
    setHeaders: (reply, filePath) => {
      const p = filePath.replace(/\\/g, '/');
      const immutable =
        /\/(vendor|fonts)\//.test(p) ||
        /\/(og\.png|favicon[^/]*|apple-touch-icon[^/]*\.png|android-chrome[^/]*\.png|site\.webmanifest)$/.test(p);
      reply.header('Cache-Control', immutable ? 'public, max-age=2592000, immutable' : 'public, max-age=3600');
    },
  });

  // --- Routes API ---
  await registerRoutes(app);

  return app;
}
