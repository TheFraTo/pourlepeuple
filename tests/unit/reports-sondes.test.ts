import { describe, it, expect } from 'vitest';
import { estSonde, type Report } from '../../src/services/reports/reports.service.js';

/**
 * Séparation des vrais signalements et des sondes d'API.
 *
 * Les appels directs à /api/report noient les messages venus du formulaire.
 *
 * Le critère est la présence de `path` : le formulaire (public/app.js) envoie toujours
 * `location.pathname`, qui ne peut pas être vide. Ces tests verrouillent ce contrat —
 * une liste d'outils autorisés, elle, masquerait de VRAIS signalements dès le premier
 * outil ajouté, ce qui est l'échec le plus coûteux ici.
 */
describe('signalements — sondes d’API contre formulaire du site', () => {
  it('une entrée sans chemin est une sonde', () => {
    const r: Report = { t: 1, toolId: 'sonde', message: 'essai' };
    expect(estSonde(r)).toBe(true);
  });

  it('une entrée venue du formulaire porte toujours son chemin', () => {
    const r: Report = { t: 1, toolId: 'img-convert', locale: 'fr', path: '/image/convertir' };
    expect(estSonde(r)).toBe(false);
  });

  it('un chemin vide ne vaut pas un chemin', () => {
    const r: Report = { t: 1, toolId: 'x', path: '' };
    expect(estSonde(r)).toBe(true);
  });

  it('ne se fie pas au nom de l’outil : un outil inconnu reste un vrai signalement', () => {
    // Le point important : un outil ajouté demain ne doit pas être pris pour une sonde.
    const r: Report = { t: 1, toolId: 'outil-invente-demain', locale: 'fr', path: '/nouveau/outil' };
    expect(estSonde(r)).toBe(false);
  });
});
