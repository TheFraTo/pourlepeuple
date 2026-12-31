import { describe, it, expect, afterEach, vi } from 'vitest';
import { createSession, getSession, destroySession, sessionEncoreValide } from '../../src/services/admin/auth.service.js';
import { config } from '../../src/config/env.js';

/**
 * Le flux temps réel du tableau de bord (`/admin/api/stream`) ne vérifiait la session qu'à
 * L'OUVERTURE. Une fois établi, il poussait l'état du serveur toutes les deux secondes
 * indéfiniment — y compris après une déconnexion ou l'expiration.
 *
 * Le correctif revérifie à chaque envoi, mais il ne pouvait pas se contenter d'appeler
 * `getSession` : cette fonction fait GLISSER l'échéance à chaque appel, ce qui est juste pour
 * une requête du visiteur et faux pour un contrôle automatique. Un flux se vérifiant lui-même
 * toutes les deux secondes aurait maintenu la session en vie pour toujours.
 *
 * PREMIÈRE VERSION DE CE FICHIER : elle ne prouvait RIEN. Elle appelait trois fois
 * `sessionEncoreValide` puis vérifiait que `createdAt` n'avait pas bougé — or aucune
 * implémentation ne touche jamais `createdAt`, seul `expiresAt` glisse. Une version fautive
 * écrite `return getSession(id) !== null`, c'est-à-dire exactement le piège que le correctif
 * dit éviter, aurait passé les trois tests à l'identique. Trouvé en relecture.
 *
 * Le non-glissement n'est pas observable par l'API publique — `getSession` réécrit `expiresAt`
 * avant de rendre l'objet. Le seul test discriminant passe donc par une HORLOGE SIMULÉE : on
 * vérifie qu'une session expire quand même, malgré des dizaines de contrôles entre-temps.
 */

const TTL = config.admin.sessionTtlMs;

afterEach(() => { vi.useRealTimers(); });

describe('sessions du tableau de bord', () => {
  it('« encore valide » ne prolonge PAS l’échéance — la session expire quand même', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-11T12:00:00Z'));
    const id = createSession('admin-test');

    // Trente contrôles répartis sur presque toute la durée de vie : c'est le régime exact du
    // flux, qui se vérifie toutes les deux secondes.
    for (let i = 1; i <= 30; i += 1) {
      vi.setSystemTime(new Date(Date.now() + Math.floor(TTL / 40)));
      expect(sessionEncoreValide(id), `contrôle n°${i} : la session est encore vivante`).toBe(true);
    }

    // ARITHMÉTIQUE DE L'INSTANT FINAL, et elle est le cœur du test.
    //
    // Après la boucle, il s'est écoulé 30 × TTL/40 = 0,75 × TTL depuis la création.
    //   • implémentation correcte : l'échéance est restée à TTL ;
    //   • implémentation fautive : chaque contrôle l'a repoussée, elle vaut 1,75 × TTL.
    // Il faut donc atterrir STRICTEMENT ENTRE les deux, soit une avance comprise entre
    // 0,25 × TTL et 1 × TTL. Ma première version avançait d'exactement TTL et tombait pile sur
    // la borne de la version fautive — les deux rendaient `false`, et le test ne prouvait
    // toujours rien. Vérifié depuis en installant la version fautive : ce test échoue.
    vi.setSystemTime(new Date(Date.now() + Math.floor(TTL / 2)));
    expect(sessionEncoreValide(id), 'trente contrôles ne doivent pas avoir prolongé la session').toBe(false);
  });

  it('CONTRASTE : `getSession`, lui, PROLONGE — d’où l’existence de la seconde fonction', () => {
    // Le test miroir. Sans lui, rien ne dit que les deux fonctions diffèrent réellement :
    // c'est ce contraste qui donne sa valeur au test précédent.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-11T12:00:00Z'));
    const id = createSession('admin-test');

    for (let i = 0; i < 30; i += 1) {
      vi.setSystemTime(new Date(Date.now() + Math.floor(TTL / 40)));
      expect(getSession(id)).not.toBeNull();
    }

    // Même instant que dans le test précédent, résultat OPPOSÉ : la session a glissé.
    vi.setSystemTime(new Date(Date.now() + Math.floor(TTL / 2)));
    expect(getSession(id), 'getSession fait glisser l’échéance à chaque appel').not.toBeNull();
    destroySession(id);
  });

  it('rend faux dès que la session est détruite — ce que le flux doit détecter', () => {
    const id = createSession('admin-test');
    expect(sessionEncoreValide(id)).toBe(true);
    destroySession(id);
    expect(sessionEncoreValide(id), 'un flux ouvert doit se fermer après une déconnexion').toBe(false);
  });

  it('rend faux sur un identifiant absent ou inventé', () => {
    expect(sessionEncoreValide(undefined)).toBe(false);
    expect(sessionEncoreValide('')).toBe(false);
    expect(sessionEncoreValide('0'.repeat(64))).toBe(false);
  });
});
