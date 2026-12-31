import { config } from '../config/env.js';
import { AppError } from './errors.js';

export interface LimiterStats {
  active: number;
  queued: number;
  max: number;
}

export interface Limiter {
  acquire(): Promise<void>;
  release(): void;
  readonly stats: LimiterStats;
}

/**
 * Sémaphore asynchrone : au plus `max` exécutions simultanées. Au-delà, les appels
 * patientent dans une file (FIFO) plafonnée à `queueMax` ; un appel qui attend plus
 * de `waitMs` est rejeté (503), comme une file déjà pleine.
 */
export function makeSemaphore(max: number, queueMax: number, waitMs: number): Limiter {
  let active = 0;
  const waiters: Array<{ grant: () => void }> = [];

  return {
    acquire(): Promise<void> {
      if (active < max) {
        active += 1;
        return Promise.resolve();
      }
      if (waiters.length >= queueMax) {
        return Promise.reject(new AppError('Service momentanément surchargé, réessayez dans un instant.', 503));
      }
      return new Promise<void>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout>;
        const entry = {
          grant: () => {
            clearTimeout(timer);
            resolve();
          },
        };
        timer = setTimeout(() => {
          const i = waiters.indexOf(entry);
          if (i >= 0) waiters.splice(i, 1);
          reject(new AppError('Service occupé (délai d’attente dépassé), réessayez.', 503));
        }, waitMs);
        waiters.push(entry);
      });
    },

    release(): void {
      const next = waiters.shift();
      if (next) next.grant(); // le créneau est transféré : `active` reste inchangé
      else active = Math.max(0, active - 1);
    },

    get stats(): LimiterStats {
      return { active, queued: waiters.length, max };
    },
  };
}

const limiter = makeSemaphore(config.heavy.concurrency, config.heavy.queueMax, config.heavy.waitMs);

// File dédiée au détourage ML (worker isolé, 1,2 à 2,5 Go par image selon sa taille) : séparée de la file
// générale pour la plafonner indépendamment (1 par défaut) et protéger la mémoire du serveur.
const mlLimiter = makeSemaphore(config.heavy.mlConcurrency, config.heavy.queueMax, config.heavy.waitMs);

/** Exécute `fn` dans la limite de traitements lourds simultanés (sinon file d'attente puis 503). */
export async function runHeavy<T>(fn: () => Promise<T>): Promise<T> {
  await limiter.acquire();
  try {
    return await fn();
  } finally {
    limiter.release();
  }
}

/** Comme `runHeavy`, mais sur la file ML dédiée (détourage). */
export async function runMl<T>(fn: () => Promise<T>): Promise<T> {
  await mlLimiter.acquire();
  try {
    return await fn();
  } finally {
    mlLimiter.release();
  }
}

/** État des files (pour le healthcheck / futur dashboard admin). */
export function heavyStats(): LimiterStats & { ml: LimiterStats } {
  return { ...limiter.stats, ml: mlLimiter.stats };
}
