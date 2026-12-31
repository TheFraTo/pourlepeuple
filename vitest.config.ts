import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Les sources utilisent la convention NodeNext (imports en ".js" pointant
    // vers des ".ts"). extensionAlias permet à Vitest de les résoudre.
    extensionAlias: { '.js': ['.ts', '.js'] },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Isole les donnees : sans cela la suite ecrit dans data/metrics.json et
    // data/reports.jsonl, c est-a-dire les donnees reelles du poste de developpement.
    setupFiles: ['./tests/setup.ts'],
    pool: 'forks',
    // Plusieurs fichiers d'integration montent une application Fastify complete dans leur
    // `beforeAll` — une centaine de routes, six langues. Sur une machine chargee (ou quand
    // l'antivirus inspecte un fichier fraichement ecrit : mesure faite, 4 ms par lecture de
    // public/app.js au repos contre 162 ms juste apres l'ecriture), ces montages depassent
    // les 10 s par defaut et la suite devient capricieuse SANS qu'aucun code soit en cause.
    // On laisse donc de la marge : un vrai blocage sera toujours attrape, simplement plus tard.
    hookTimeout: 60_000,
    testTimeout: 30_000,
    // Paquets natifs / à assets locaux : chargés via Node (pas via Vite) pour que
    // leurs binaires et modèles ONNX se résolvent correctement.
    server: {
      deps: {
        external: ['@imgly/background-removal-node', 'onnxruntime-node'],
      },
    },
  },
});
