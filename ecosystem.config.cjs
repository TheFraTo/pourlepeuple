// Exemple de configuration PM2 : « pm2 start ecosystem.config.cjs » après `npm run build`.
module.exports = {
  apps: [
    {
      name: 'pourlepeuple',
      script: 'dist/server.js',
      // Exemple pour HEAVY_CONCURRENCY=2 et HEAVY_ML_CONCURRENCY=1.
      //
      // Le seuil doit rester AU-DESSUS de l'usage normal, sinon PM2 tue des traitements légitimes,
      // et EN DESSOUS de la mémoire disponible, sinon il ne protège rien. Mesuré sous Linux sur des
      // images de 99 Mpx (le plafond est à 100) : une rotation de 45°, l'outil image le plus
      // gourmand, monte à 1,7 Go ; deux à la fois, à 3,2 Go.
      //
      // PM2 contrôle toutes les 30 secondes : ce seuil arrête une fuite, pas un pic. Contre les
      // pics, c'est la file d'attente qui protège. PM2 ne voit pas non plus les programmes lancés
      // à côté : le détourage prend jusqu'à 2,5 Go de plus.
      max_memory_restart: '3500M',
      // max_restarts élevé + pas de min_uptime : un crash transitoire au boot ne doit JAMAIS
      // faire abandonner pm2 (sinon l'app reste DOWN jusqu'à intervention humaine).
      // Pool de threads libuv : 4 par defaut. C'est celui qu'utilisent les operations
      // fichier et la compression zlib — PAS sharp, qui a son propre pool libvips (regle
      // par sharp.concurrency). Avec plusieurs travaux lourds en parallele qui lisent, ecrivent et
      // compressent, 4 threads deviennent un goulot. 8 coute 4 threads au repos, soit
      // quelques Mo de pile. Doit etre pose AVANT le demarrage du processus : le mettre
      // dans .env serait trop tard, libuv ayant deja dimensionne son pool.
      env: { NODE_ENV: 'production', UV_THREADPOOL_SIZE: '8' },
      max_restarts: 50,
      exp_backoff_restart_delay: 200,
      kill_timeout: 8000,
    },
  ],
};
