import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import cookie from '@fastify/cookie';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config/env.js';

/**
 * Chemins URL des fichiers réellement présents dans `public/`, dressés au démarrage.
 *
 * Le dossier est servi à la racine par `@fastify/static` : un fichier `public/assets/app.css`
 * répond donc sur `/assets/app.css`. L'inventaire est fait une seule fois — un déploiement
 * redémarre le processus, et rien n'écrit dans `public/` en cours d'exécution.
 *
 * En cas d'échec de lecture, l'ensemble est VIDE : le plafond s'appliquerait alors aussi aux
 * vrais actifs, ce qui dégrade la navigation mais ne laisse aucun trou. C'est le bon sens du
 * repli pour une règle de sécurité.
 */
async function inventaireStatique(): Promise<Set<string>> {
  const racine = path.join(process.cwd(), 'public');
  const chemins = new Set<string>();
  async function parcourir(dossier: string): Promise<void> {
    // Le try/catch est PAR DOSSIER et non autour du parcours entier. Enveloppé en haut, un
    // seul sous-dossier illisible — droits, course avec un déploiement qui recrée `public/` —
    // faisait remonter l'exception et jetait les dizaines d'entrées déjà collectées : un
    // incident local devenait global.
    let entrees;
    try {
      entrees = await readdir(dossier, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entrees) {
      const complet = path.join(dossier, e.name);
      if (e.isDirectory()) await parcourir(complet);
      else chemins.add(`/${path.relative(racine, complet).split(path.sep).join('/')}`);
    }
  }
  await parcourir(racine);
  return chemins;
}

/**
 * Durcissement HTTP : en-têtes (helmet), CORS configurable, rate-limiting par IP.
 * Enregistré via fastify-plugin pour s'appliquer à toute l'instance (non encapsulé).
 */
export default fp(
  async (app) => {
    await app.register(helmet, {
      // CSP : tout est auto-hébergé (Tailwind compilé, polices, pdf.js/pdf-lib sous /vendor) →
      // 'self' suffit. 'unsafe-inline' uniquement pour les styles (attributs style="" en SSR ;
      // aucun script inline exécutable). 'wasm-unsafe-eval' autorise les décodeurs WASM de pdf.js
      // SANS autoriser l'eval JS. data:/blob: pour les aperçus canvas et les workers pdf.js.
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          workerSrc: ["'self'", 'blob:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: [],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // HSTS : 1 an + sous-domaines + preload (éligibilité liste preload navigateurs).
      strictTransportSecurity: {
        maxAge: 31_536_000, // 1 an
        includeSubDomains: true,
        preload: true,
      },
    });

    // Permissions-Policy : refuse explicitement les fonctionnalités sensibles que
    // le site n'utilise jamais (helmet ne couvre pas cet en-tête par défaut).
    // + Cache-Control: no-store sur les réponses /api/ (résultats par fichier, JSON sensibles
    //   — EXIF/GPS, hashs, mots de passe générés) : jamais mis en cache navigateur/intermédiaire.
    app.addHook('onSend', async (req, reply, payload) => {
      reply.header(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=(), browsing-topics=()',
      );
      if (req.url.startsWith('/api/') && !reply.getHeader('cache-control')) {
        reply.header('Cache-Control', 'no-store');
      }
      return payload;
    });

    await app.register(cors, {
      origin: config.cors.origin,
      methods: ['GET', 'POST', 'OPTIONS'],
    });

    // Inventaire des fichiers RÉELLEMENT servis, dressé une fois au démarrage.
    //
    // L'exemption portait jusqu'ici sur la FORME de l'URL — tout chemin finissant par une
    // extension d'actif. Or `allowList` s'exécute avant le routage : un chemin inventé qui
    // finit par « .png » n'existe pas, part en 404, et ce 404 rend une PAGE HTML COMPLÈTE.
    // Mesuré : 260 requêtes sur `/inexistant-N.png` passent toutes, quand
    // `/inexistant-N` est plafonné dès la 81ᵉ.
    //
    // Ce que cela ouvrait n'est pas une affaire de bande passante — les actifs exemptés sont
    // bien plus lourds que la page 404 : `app.js` pèse 153 Ko contre 9,3 Ko pour un 404. C'est
    // un canal de requêtes ILLIMITÉ EN NOMBRE vers un rendu dynamique, et un sondage d'URL
    // sans aucun plafond : exactement le scénario que documente le README de
    // `@fastify/rate-limit` sous « Preventing guessing of URLs through 404s ».
    //
    // On exempte donc ce qui EXISTE, et non ce qui en a la forme. La raison d'être de
    // l'exemption est intacte : une page charge huit à douze actifs réels, tous exemptés, et
    // une navigation normale ne fait toujours pas sauter le plafond.
    const actifs = await inventaireStatique();
    // `public/assets/app.css` est produit par Tailwind au build et n'est pas suivi par git :
    // un démarrage qui précède `npm run css:build` donnerait un serveur qui plafonne sa propre
    // feuille de style pour toute la durée du processus. Assez grave pour mériter autre chose
    // qu'une ligne d'information noyée dans le flot de démarrage.
    const manquants = ['/app.js', '/assets/app.css'].filter((f) => !actifs.has(f));
    if (actifs.size === 0 || manquants.length > 0) {
      app.log.warn(
        `rate-limit : inventaire statique incomplet (${actifs.size} fichiers`
        + `${manquants.length ? `, manquants : ${manquants.join(' ')}` : ''}). `
        + 'Ces actifs seront PLAFONNÉS — lancer « npm run build » avant de démarrer.',
      );
    } else {
      app.log.info(`rate-limit : ${actifs.size} fichiers statiques exemptés du plafond`);
    }

    await app.register(rateLimit, {
      max: config.rateLimit.max,
      timeWindow: config.rateLimit.window,
      allowList: (req) => {
        const p = req.url.split('?')[0];
        // Ressources SEO publiques : servies par une route, pas par un fichier (crawl
        // Googlebot du sitemap et du robots.txt).
        if (p === '/sitemap.xml' || p === '/robots.txt') return true;
        return actifs.has(p);
      },
    });

    // Cookies signés (sessions admin).
    await app.register(cookie, { secret: config.admin.sessionSecret });
  },
  { name: 'security' },
);
