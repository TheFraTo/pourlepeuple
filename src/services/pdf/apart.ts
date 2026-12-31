import { rename } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/env.js';
import { makeSemaphore, runHeavy } from '../../utils/concurrency.js';
import { AppError } from '../../utils/errors.js';
import { executerApart } from '../../utils/processus.js';
import { dossierJetable } from '../../utils/tmp.js';

/**
 * Seule porte d'entrée vers les services qui ouvrent un PDF reçu avec pdf-lib.
 *
 * Quelques octets suffisent pour annoncer des milliards de pages, d'entrées d'index ou d'octets
 * décompressés. Le site tient dans un seul processus : chaque PDF est donc ouvert, modifié et
 * enregistré dans un processus à part, dont la mémoire et la durée sont limitées.
 *
 * Ne pas importer `load.ts` ni ces services ailleurs : `tests/unit/pdf-pieges.test.ts` le vérifie.
 */
type Fonction = (...args: never[]) => Promise<unknown>;
type File = <T>(fn: () => Promise<T>) => Promise<T>;

/** Le module choisit le nom de son fichier : lui donner un dossier à part permet de tout effacer s'il est tué. */
const executer = (delaiMs: number, appel: object): Promise<unknown> => dossierJetable('pdf-', async (dossier) => {
  const resultat = JSON.parse(await executerApart('pdf', [], {
    memoireMo: 1000,
    delaiMs,
    dossier,
    entree: JSON.stringify(appel),
    echec: new AppError('Ce PDF est trop complexe pour notre serveur, ou abîmé. Essayez de le diviser, ou l’outil « Réparer un PDF ».', 413),
  })) as unknown;
  if (typeof resultat !== 'string') return resultat;
  const sortie = path.join(config.dirs.output, path.basename(resultat));
  await rename(resultat, sortie);
  return sortie;
});

const isoler = (file: File, delaiMs: number) => (
  <M>() => <K extends keyof M & string>(module: string, fonction: K): M[K] => (
    ((...args: unknown[]) => file(() => executer(delaiMs, { module, fonction, args }))) as Fonction as M[K]
  )
);

const travail = isoler(runHeavy, 120_000);
export const attachToPdf = travail<typeof import('./attach.service.js')>()('attach.service', 'attachToPdf');
export const cropPdf = travail<typeof import('./crop.service.js')>()('crop.service', 'cropPdf');
export const fillPdfForm = travail<typeof import('./fill-form.service.js')>()('fill-form.service', 'fillPdfForm');
export const flattenPdf = travail<typeof import('./flatten.service.js')>()('flatten.service', 'flattenPdf');
export const nUpPdf = travail<typeof import('./impose.service.js')>()('impose.service', 'nUpPdf');
export const bookletPdf = travail<typeof import('./impose.service.js')>()('impose.service', 'bookletPdf');
export const mergePdfs = travail<typeof import('./merge.service.js')>()('merge.service', 'mergePdfs');
export const stripPdfMetadata = travail<typeof import('./metadata.service.js')>()('metadata.service', 'stripPdfMetadata');
export const organizePdf = travail<typeof import('./organize.service.js')>()('organize.service', 'organizePdf');
export const addPageNumbers = travail<typeof import('./page-numbers.service.js')>()('page-numbers.service', 'addPageNumbers');
export const reversePdf = travail<typeof import('./pages.service.js')>()('pages.service', 'reversePdf');
export const evenOddPdf = travail<typeof import('./pages.service.js')>()('pages.service', 'evenOddPdf');
export const duplicatePdf = travail<typeof import('./pages.service.js')>()('pages.service', 'duplicatePdf');
export const addBlankPage = travail<typeof import('./pages.service.js')>()('pages.service', 'addBlankPage');
export const insertPdf = travail<typeof import('./pages.service.js')>()('pages.service', 'insertPdf');
export const rotatePdf = travail<typeof import('./rotate.service.js')>()('rotate.service', 'rotatePdf');
export const signPdfVisual = travail<typeof import('./sign-visual.service.js')>()('sign-visual.service', 'signPdfVisual');
export const splitAllPdf = travail<typeof import('./split-all.service.js')>()('split-all.service', 'splitAllPdf');
export const splitPdf = travail<typeof import('./split.service.js')>()('split.service', 'splitPdf');
export const addHeaderFooter = travail<typeof import('./stamp.service.js')>()('stamp.service', 'addHeaderFooter');
export const addBates = travail<typeof import('./stamp.service.js')>()('stamp.service', 'addBates');
export const watermarkPdf = travail<typeof import('./watermark.service.js')>()('watermark.service', 'watermarkPdf');

// Contrôles faits avant ou après un programme externe. Leur file est séparée de `runHeavy`, car
// certains services les appellent en occupant déjà un créneau : ils s'attendraient eux-mêmes.
const controles = makeSemaphore(config.heavy.concurrency, config.heavy.queueMax, config.heavy.waitMs);
const controle = isoler(async (fn) => {
  await controles.acquire();
  try { return await fn(); } finally { controles.release(); }
}, 30_000)<typeof import('./load.js')>();
export const verifierPdfExploitable = controle('load', 'verifierPdfExploitable');
export const verifierPdfRendu = controle('load', 'verifierPdfRendu');
export const verifierPagesConservees = controle('load', 'verifierPagesConservees');
export const refuserSiProtege = controle('load', 'refuserSiProtege');
export const estPdfChiffre = controle('load', 'estPdfChiffre');
