import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { resoudrePublic, PORTS_AUTORISES } from '../../utils/ssrf.js';
import { recordSecurity } from '../metrics/metrics.service.js';

/** Adresse vérifiée, à laquelle le proxy se connecte. */
export interface Cible {
  address: string;
  family: number;
  port?: number;
}

/** Rend l'adresse à joindre, ou `null` pour refuser. */
export type Autoriser = (hote: string, port: number) => Promise<Cible | null>;

export interface ProxyFiltrant {
  url: string;
  fermer(): Promise<void>;
}

const DELAI_MS = 30_000;
/** En-têtes propres à une connexion : ils ne se recopient pas d'un côté à l'autre du proxy. */
const EN_TETES_DE_LIAISON = ['connection', 'keep-alive', 'proxy-authenticate', 'trailer', 'transfer-encoding', 'upgrade'];

const autoriserPublic: Autoriser = async (hote, port) => {
  const cible = PORTS_AUTORISES.has(port) ? await resoudrePublic(hote) : null;
  if (!cible) recordSecurity('ssrf');
  return cible;
};

/** Lit « hôte:port », crochets IPv6 compris. */
function lireAutorite(autorite: string): { hote: string; port: number } | null {
  const m = /^(\[[0-9a-f:.]{2,45}\]|[^:[\]/@\s]{1,253}):(\d{1,5})$/i.exec(autorite);
  return m ? { hote: m[1]!, port: Number(m[2]) } : null;
}

/**
 * Seule sortie réseau de Chromium.
 *
 * Une page web choisie par un visiteur exécute son propre JavaScript sur notre machine. Filtrer
 * depuis Playwright laisse des trous : redirections, nouvelles fenêtres, WebSocket, et nom de
 * domaine qui change d'adresse entre le contrôle et la connexion. Ici, tout passe par un seul
 * point, et la connexion part vers l'adresse qui vient d'être vérifiée, jamais vers un nom.
 *
 * Le proxy n'écoute que sur la boucle locale.
 */
export async function demarrerProxy(autoriser: Autoriser = autoriserPublic): Promise<ProxyFiltrant> {
  const connexions = new Set<Duplex>();
  const suivre = (s: Duplex): void => {
    connexions.add(s);
    s.once('close', () => connexions.delete(s));
  };

  const serveur = http.createServer((req, res) => {
    const refuser = (code: number): void => {
      if (res.headersSent) res.destroy();
      else res.writeHead(code, { connection: 'close' }).end();
    };
    void (async () => {
      let url: URL;
      try {
        url = new URL(req.url ?? '');
      } catch {
        return refuser(403);
      }
      if (url.protocol !== 'http:') return refuser(403);
      const port = Number(url.port || 80);
      const cible = await autoriser(url.hostname, port);
      if (!cible) return refuser(403);

      const entetes: http.OutgoingHttpHeaders = { ...req.headers, host: url.host };
      delete entetes['proxy-connection'];
      delete entetes['proxy-authorization'];
      const sortie = http.request({
        host: cible.address,
        family: cible.family,
        port: cible.port ?? port,
        method: req.method,
        path: url.pathname + url.search,
        headers: entetes,
        timeout: DELAI_MS,
        agent: false,
      }, (rep) => {
        rep.on('error', () => res.destroy());
        // Le site visité choisit ces valeurs, et `writeHead` LÈVE sur un statut ou un en-tête
        // invalide. Hors d'un `try`, cette erreur arrêterait le site entier.
        try {
          const statut = rep.statusCode ?? 0;
          if (statut < 200 || statut > 599) throw new Error('statut invalide');
          const recus = { ...rep.headers };
          for (const nom of EN_TETES_DE_LIAISON) delete recus[nom];
          res.writeHead(statut, recus);
          rep.pipe(res);
        } catch {
          rep.destroy();
          refuser(502);
        }
      });
      // Réponse « 101 », ou connexion fermée sans réponse : aucun autre événement ne le dit.
      sortie.on('close', () => { if (!res.headersSent) refuser(502); });
      sortie.on('timeout', () => sortie.destroy());
      sortie.on('error', () => refuser(502));
      res.on('close', () => sortie.destroy());
      req.pipe(sortie);
    })().catch(() => refuser(502));
  });

  // HTTPS et WebSocket : un tunnel vers l'adresse vérifiée.
  serveur.on('connect', (req, client: Duplex, tete: Buffer) => {
    client.on('error', () => client.destroy());
    const refuser = (code: string): void => { client.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`); };
    void (async () => {
      const lu = lireAutorite(req.url ?? '');
      const cible = lu && await autoriser(lu.hote, lu.port);
      if (!lu || !cible) return refuser('403 Forbidden');
      if (client.destroyed) return;

      let ouvert = false;
      const sortie = net.connect({ host: cible.address, family: cible.family, port: cible.port ?? lu.port });
      suivre(sortie);
      sortie.setTimeout(DELAI_MS, () => sortie.destroy());
      sortie.on('connect', () => {
        ouvert = true;
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (tete.length) sortie.write(tete);
        sortie.pipe(client).pipe(sortie);
      });
      sortie.on('error', () => (ouvert ? client.destroy() : refuser('502 Bad Gateway')));
      sortie.on('close', () => { if (ouvert) client.destroy(); else refuser('502 Bad Gateway'); });
      client.on('close', () => sortie.destroy());
    })().catch(() => client.destroy());
  });

  serveur.on('connection', suivre);
  serveur.on('clientError', (_e, s) => s.destroy());
  await new Promise<void>((resolve, reject) => {
    serveur.once('error', reject);
    serveur.listen(0, '127.0.0.1', resolve);
  });

  return {
    url: `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`,
    fermer: () => new Promise((resolve) => {
      serveur.close(() => resolve());
      for (const s of connexions) s.destroy();
    }),
  };
}
