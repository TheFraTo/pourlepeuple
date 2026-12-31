/**
 * Isolation des données pendant les tests.
 *
 * Sans ce fichier, la suite écrivait dans `data/metrics.json` et `data/reports.jsonl` —
 * c'est-à-dire les données réelles du poste de développement.
 *
 * Ces variables doivent être posées AVANT que `src/config/env.ts` ne soit importé : il lit
 * l'environnement au chargement du module. Vitest exécute les `setupFiles` avant les
 * imports du fichier de test, ce qui garantit l'ordre.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';

// Le serveur crée ces dossiers à son démarrage ; les tests d'un service isolé ne le démarrent pas.
for (const d of ['tmp/uploads', 'tmp/output']) mkdirSync(d, { recursive: true });

const dossier = mkdtempSync(path.resolve('tmp', 'pp-tests-'));

process.env.METRICS_FILE = path.join(dossier, 'metrics.json');
process.env.REPORTS_FILE = path.join(dossier, 'reports.jsonl');
// Adresse réservée à la documentation : sert à vérifier l'exclusion de l'opérateur.
process.env.EXCLUDED_IPS = '192.0.2.10';

// Le dossier temporaire disparaît avec le processus de test.
process.on('exit', () => {
  try { rmSync(dossier, { recursive: true, force: true }); } catch { /* rien à sauver ici */ }
});
