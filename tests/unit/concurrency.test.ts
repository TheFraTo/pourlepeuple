import { describe, it, expect } from 'vitest';
import { makeSemaphore } from '../../src/utils/concurrency.js';

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('makeSemaphore', () => {
  it('limite à N exécutions simultanées', async () => {
    const sem = makeSemaphore(2, 50, 1000);
    let running = 0;
    let maxRunning = 0;

    const task = async () => {
      await sem.acquire();
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await delay(20);
      running -= 1;
      sem.release();
    };

    await Promise.all([task(), task(), task(), task(), task()]);
    expect(maxRunning).toBe(2);
    expect(sem.stats.active).toBe(0);
    expect(sem.stats.queued).toBe(0);
  });

  it('rejette (503) quand la file est pleine', async () => {
    const sem = makeSemaphore(1, 1, 1000); // 1 actif, 1 en file max
    await sem.acquire(); // créneau pris
    const queued = sem.acquire(); // entre en file (1/1)
    await expect(sem.acquire()).rejects.toMatchObject({ statusCode: 503 }); // file pleine → 503
    sem.release(); // libère → le 2e passe
    await expect(queued).resolves.toBeUndefined();
  });

  it('rejette (503) après le délai d’attente', async () => {
    const sem = makeSemaphore(1, 50, 25); // attente max 25 ms
    await sem.acquire();
    await expect(sem.acquire()).rejects.toMatchObject({ statusCode: 503 });
  });

  it('transmet le créneau en FIFO', async () => {
    const sem = makeSemaphore(1, 50, 1000);
    await sem.acquire();
    const order: number[] = [];
    const p1 = sem.acquire().then(() => order.push(1));
    const p2 = sem.acquire().then(() => order.push(2));
    sem.release(); // p1
    await p1;
    sem.release(); // p2
    await p2;
    expect(order).toEqual([1, 2]);
  });
});
