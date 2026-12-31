import type { Browser, BrowserContext } from 'playwright';
import { AppError } from '../../utils/errors.js';
import { demarrerProxy } from './proxy-filtrant.js';

// Ferme Chromium après cette durée d'inactivité (libère ~250-300 Mo sur une petite machine).
const IDLE_MS = 120_000;

let browserPromise: Promise<Browser> | null = null;
let active = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Ferme les chemins réseau qui évitent un proxy : résolution DNS directe, QUIC et WebRTC en UDP.
 */
export const ARGUMENTS_CHROMIUM = [
  '--disable-dev-shm-usage',
  '--disable-quic',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
];

/**
 * Retire aux pages ce qui n'a aucune utilité pour une capture : réseau en UDP et nouvelles
 * fenêtres. Ces dernières figent par moments le chargement quand la page contient aussi un cadre
 * vers le même site.
 */
export async function preparerContexte(contexte: BrowserContext): Promise<void> {
  await contexte.addInitScript(() => {
    for (const nom of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) {
      Reflect.deleteProperty(globalThis, nom);
    }
    Object.defineProperty(globalThis, 'open', { value: () => null });
  });
}

/**
 * Chromium est chargé à la DEMANDE, pas au démarrage : `server.ts` importe `closeBrowser`, et cet
 * import suffisait à garder tout playwright en mémoire (environ 70 Mo) pour deux outils.
 * `import type` est effacé à la compilation et ne charge rien.
 */
function launch(): Promise<Browser> {
  if (!browserPromise) {
    const lancement = (async () => {
      const { chromium } = await import('playwright');
      const proxy = await demarrerProxy();
      const options = { headless: true, args: ARGUMENTS_CHROMIUM, proxy: { server: proxy.url } };
      try {
        const browser = await chromium.launch({ ...options, chromiumSandbox: true }).catch(async (err: Error) => {
          // Certains systèmes interdisent les espaces de noms dont le bac à sable a besoin.
          const sansBac = await chromium.launch(options);
          // eslint-disable-next-line no-console
          console.warn('[browser] bac à sable de Chromium indisponible, démarrage sans lui :', err.message.split('\n')[0]);
          return sansBac;
        });
        browser.on('disconnected', () => {
          if (browserPromise === lancement) browserPromise = null;
          void proxy.fermer();
        });
        return browser;
      } catch (err) {
        await proxy.fermer();
        throw err;
      }
    })();
    browserPromise = lancement;
    lancement.catch(() => {
      if (browserPromise === lancement) browserPromise = null; // permet une nouvelle tentative
    });
  }
  return browserPromise;
}

function scheduleIdleClose(): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (active === 0) void closeBrowser();
  }, IDLE_MS);
}

/** Exécute `fn` avec l'instance Chromium partagée ; relancée à la demande, fermée après inactivité. */
export async function withBrowser<T>(fn: (browser: Browser) => Promise<T>): Promise<T> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  let browser: Browser;
  try {
    browser = await launch();
  } catch {
    throw new AppError('Chromium indisponible (npx playwright install chromium).', 503);
  }
  active += 1;
  try {
    return await fn(browser);
  } finally {
    active -= 1;
    if (active === 0) scheduleIdleClose();
  }
}

/** Ferme l'instance Chromium (inactivité ou arrêt du serveur). */
export async function closeBrowser(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (!browserPromise) return;
  const current = browserPromise;
  browserPromise = null;
  const browser = await current.catch(() => null);
  if (browser) await browser.close().catch(() => undefined);
}
