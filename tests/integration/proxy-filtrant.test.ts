import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser } from 'playwright';
import { demarrerProxy, type ProxyFiltrant } from '../../src/services/web/proxy-filtrant.js';
import { ARGUMENTS_CHROMIUM, preparerContexte } from '../../src/services/web/browser.js';
import { sans } from '../programmes.js';

/**
 * « Page web en PDF » ouvre une page choisie par le visiteur. Son JavaScript ne doit atteindre
 * aucun service interne, quel que soit le chemin : redirection, nouvelle fenêtre, WebSocket,
 * nom de domaine qui change d'adresse.
 *
 * Deux serveurs locaux : l'un joue le site public, l'autre le service interne qui ne doit
 * JAMAIS recevoir de connexion. Seul le nom `public.test` est autorisé.
 */
let site: http.Server;
let interne: net.Server;
let proxy: ProxyFiltrant;
let touches = 0;
let html = '';
/** Réponse brute du site, pour jouer un serveur qui ne respecte pas le protocole. */
let reponseBrute = '';
const port = (s: net.Server): number => (s.address() as AddressInfo).port;
const ecouter = (s: net.Server): Promise<void> => new Promise((r) => { s.listen(0, '127.0.0.1', r); });

beforeAll(async () => {
  site = http.createServer((req, res) => {
    if (reponseBrute) { res.socket!.end(reponseBrute); return; }
    if (req.url === '/vers-interne') {
      res.writeHead(302, { location: `http://127.0.0.1:${port(interne)}/secret` }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(html || `recu ${req.method} ${req.url} ${req.headers.host}`);
  });
  interne = net.createServer((s) => { touches += 1; s.on('error', () => undefined); s.end(); });
  await Promise.all([ecouter(site), ecouter(interne)]);
  proxy = await demarrerProxy(async (hote, p) => (
    hote === 'public.test' && (p === 80 || p === 443) ? { address: '127.0.0.1', family: 4, port: port(site) } : null
  ));
});
afterAll(async () => { await proxy.fermer(); site.close(); interne.close(); });
beforeEach(() => { touches = 0; html = ''; reponseBrute = ''; });

/** Envoie une requête brute au proxy et rend la réponse. */
function brut(texte: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const s = net.connect(Number(new URL(proxy.url).port), '127.0.0.1', () => s.write(texte));
    let recu = '';
    s.on('data', (d) => { recu += d.toString('latin1'); });
    s.on('close', () => resolve(recu));
    s.on('error', reject);
    s.setTimeout(3000, () => s.destroy());
  });
}

describe('proxy filtrant', () => {
  it('laisse passer un hôte autorisé, en gardant son nom', async () => {
    const r = await brut('GET http://public.test/a?b=1 HTTP/1.1\r\nHost: public.test\r\nConnection: close\r\n\r\n');
    expect(r).toContain('200 OK');
    expect(r).toContain('recu GET /a?b=1 public.test');
  });

  it('refuse un hôte interne, en HTTP comme en tunnel', async () => {
    expect(await brut(`GET http://127.0.0.1:${port(interne)}/ HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)).toContain('403');
    expect(await brut(`CONNECT 127.0.0.1:${port(interne)} HTTP/1.1\r\nHost: x\r\n\r\n`)).toContain('403');
    expect(await brut(`CONNECT [::1]:${port(interne)} HTTP/1.1\r\nHost: x\r\n\r\n`)).toContain('403');
    expect(await brut('GET /chemin-seul HTTP/1.1\r\nHost: public.test\r\nConnection: close\r\n\r\n')).toContain('403');
    expect(touches).toBe(0);
  });

  it.each([
    ['un statut 000', 'HTTP/1.1 000 X\r\nContent-Length: 0\r\n\r\n', '502'],
    ['un statut 099', 'HTTP/1.1 099 X\r\nContent-Length: 0\r\n\r\n', '502'],
    ['un statut 999', 'HTTP/1.1 999 X\r\nContent-Length: 0\r\n\r\n', '502'],
    ['un en-tête Trailer sans découpage', 'HTTP/1.1 200 OK\r\nTrailer: X-Fin\r\nContent-Length: 2\r\n\r\nok', '200'],
    ['un changement de protocole', 'HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n', '502'],
    ['une réponse illisible', 'nimporte quoi\r\n\r\n', '502'],
  ])('survit à %s', async (_nom, reponse, attendu) => {
    // Une erreur non rattrapée ici arrête le site entier ; Vitest la signale aussi.
    reponseBrute = reponse;
    const r = await brut('GET http://public.test/ HTTP/1.1\r\nHost: public.test\r\nConnection: close\r\n\r\n');
    expect(r.split('\r\n')[0]).toContain(attendu);
  });

  it('par défaut, n’autorise que les ports du web', async () => {
    const reel = await demarrerProxy();
    try {
      const essai = (cible: string): Promise<string> => new Promise((resolve) => {
        const s = net.connect(Number(new URL(reel.url).port), '127.0.0.1', () => s.write(`CONNECT ${cible} HTTP/1.1\r\n\r\n`));
        s.once('data', (d) => { resolve(d.toString('latin1')); s.destroy(); });
      });
      expect(await essai('8.8.8.8:25')).toContain('403');
      expect(await essai('127.0.0.1:80')).toContain('403');
    } finally { await reel.fermer(); }
  });
});

describe.skipIf(sans.chromium)('Chromium derrière le proxy', { timeout: 60_000 }, () => {
  let nav: Browser;
  beforeAll(async () => {
    nav = await chromium.launch({ headless: true, args: ARGUMENTS_CHROMIUM, proxy: { server: proxy.url } });
  }, 60_000);
  afterAll(async () => { await nav.close(); });

  it('affiche une page publique', async () => {
    const ctx = await nav.newContext();
    const page = await ctx.newPage();
    html = '<title>bonjour</title>';
    await page.goto('http://public.test/');
    expect(await page.title()).toBe('bonjour');
    await ctx.close();
  });

  it('n’atteint le service interne par AUCUN chemin', async () => {
    const cible = `127.0.0.1:${port(interne)}`;
    html = `<body><script>
      window.essais = 0;
      const fini = () => { window.essais += 1; };
      fetch('http://${cible}/a', { mode: 'no-cors' }).finally(fini);
      fetch('http://localhost:${port(interne)}/b', { mode: 'no-cors' }).finally(fini);
      fetch('/vers-interne', { mode: 'no-cors' }).finally(fini);
      const ws = new WebSocket('ws://${cible}/c'); ws.onclose = fini;
      const f = document.createElement('iframe'); f.onload = fini; f.src = 'http://${cible}/d'; document.body.append(f);
      window.rtc = typeof RTCPeerConnection;
    </script>`;
    const ctx = await nav.newContext();
    await preparerContexte(ctx);
    const page = await ctx.newPage();
    await page.goto('http://public.test/');
    await page.waitForFunction('window.essais >= 5', undefined, { timeout: 20_000 });
    expect(await page.evaluate('window.rtc')).toBe('undefined');
    expect(touches).toBe(0);
    await ctx.close();
  });

  it('une nouvelle fenêtre passe aussi par le filtre', async () => {
    html = `<script>window.open('http://127.0.0.1:${port(interne)}/')</script>`;
    const ctx = await nav.newContext();
    const page = await ctx.newPage();
    const [reponse] = await Promise.all([
      ctx.waitForEvent('response', (r) => r.url().includes(String(port(interne)))),
      page.goto('http://public.test/'),
    ]);
    expect(reponse.status()).toBe(403);
    expect(touches).toBe(0);
    await ctx.close();
  });

  it('une redirection vers l’interne donne un refus', async () => {
    const ctx = await nav.newContext();
    const page = await ctx.newPage();
    const r = await page.goto('http://public.test/vers-interne');
    expect(r?.status()).toBe(403);
    expect(touches).toBe(0);
    await ctx.close();
  });
});
