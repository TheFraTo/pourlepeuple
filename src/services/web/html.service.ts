import { writeFile } from 'node:fs/promises';
import type { Page } from 'playwright';
import { preparerContexte, withBrowser } from './browser.js';
import { assertPublicUrl } from '../../utils/ssrf.js';
import { outputPath } from '../../utils/tmp.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';

const NAV_TIMEOUT = 30_000;
const USER_AGENT = 'pourlepeuple.fr/1.0 (+https://pourlepeuple.fr)';

// Message générique unique pour TOUS les échecs de chargement (anti-SSRF) :
// ne distingue pas connexion refusée / échec DNS / statut HTTP, afin de ne pas
// donner à l'attaquant un oracle sur la topologie réseau interne.
const GENERIC_LOAD_ERROR = 'Impossible de charger la page demandée.';

/**
 * Borne une opération Playwright qui ne prend pas d'option `timeout`.
 *
 * `page.setDefaultTimeout()` ne couvre PAS `page.pdf()` : le schéma `PagePdfParams` n'a aucun
 * champ timeout (contrairement à `PageScreenshotParams`), donc `Page.printToPDF` part en CDP nu
 * et ne revient jamais si la page occupe le renderer (boucle infinie en JS, par exemple). Sans
 * cette borne, `runHeavy` ne relâchait jamais son jeton : DEUX requêtes suffisaient à bloquer
 * définitivement la file lourde et à mettre ~20 outils en 503 jusqu'au redémarrage pm2.
 *
 * Le `finally` de renderPage ferme ensuite le contexte, ce qui tue le renderer emballé.
 */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new AppError(GENERIC_LOAD_ERROR, 422)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function renderPage<T>(url: string, fn: (page: Page) => Promise<T>): Promise<T> {
  // Refus expliqué, avant de prendre une place dans la file. Ensuite, chaque connexion de
  // Chromium est revérifiée par `proxy-filtrant.ts`.
  const safeUrl = await assertPublicUrl(url);

  // Chromium est l'opération la plus lourde : encadrée par la file d'attente.
  return runHeavy(() => withBrowser(async (browser) => {
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 1280, height: 800 },
      userAgent: USER_AGENT,
    });
    try {
      await preparerContexte(context);
      const page = await context.newPage();
      page.setDefaultTimeout(NAV_TIMEOUT);
      page.setDefaultNavigationTimeout(NAV_TIMEOUT);

      let resp;
      try {
        resp = await page.goto(safeUrl, { waitUntil: 'networkidle', timeout: NAV_TIMEOUT });
      } catch (err) {
        // Détail journalisé côté serveur uniquement ; le client reçoit un message
        // générique (pas d'oracle connexion-refusée / échec-DNS / statut HTTP).
        // Le message complet contient l'adresse demandée : seul le code de l'erreur est gardé.
        // eslint-disable-next-line no-console
        console.error('[html.service] navigation error:', /net::\w+/.exec(String(err))?.[0] ?? (err as Error).name);
        throw new AppError(GENERIC_LOAD_ERROR, 422);
      }
      if (resp && resp.status() >= 400) {
        // eslint-disable-next-line no-console
        console.error(`[html.service] upstream HTTP status ${resp.status()} for requested URL`);
        throw new AppError(GENERIC_LOAD_ERROR, 422);
      }

      // Borné : couvre page.pdf() (sans timeout natif) comme page.screenshot().
      return await withTimeout(fn(page), NAV_TIMEOUT);
    } finally {
      await context.close().catch(() => undefined);
    }
  }));
}

/** Capture une page web (URL) en PDF. */
export async function htmlToPdf(url: string): Promise<string> {
  return renderPage(url, async (page) => {
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' },
    });
    const out = outputPath('page.pdf');
    await writeFile(out, pdf);
    return out;
  });
}

/** Capture une page web (URL) en image (JPG ou PNG). */
export async function htmlToImage(url: string, format = 'jpg'): Promise<{ path: string; ext: string }> {
  const ext = format.toLowerCase() === 'png' ? 'png' : 'jpg';
  return renderPage(url, async (page) => {
    const buf = ext === 'png'
      ? await page.screenshot({ fullPage: true, type: 'png' })
      : await page.screenshot({ fullPage: true, type: 'jpeg', quality: 85 });
    const out = outputPath(`page.${ext}`);
    await writeFile(out, buf);
    return { path: out, ext };
  });
}
