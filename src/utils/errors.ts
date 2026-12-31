/**
 * Erreur applicative portant un code HTTP. Utilisée par les services et
 * controllers ; interceptée par le `setErrorHandler` global pour produire
 * une réponse JSON cohérente.
 */
export class AppError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

/**
 * Un fichier de 0 octet n'est jamais ce que le visiteur voulait envoyer. C'est presque
 * toujours un fichier « disponible en ligne uniquement » (OneDrive, Google Drive, iCloud)
 * que le navigateur n'a pas pu lire, et le visiteur ne le sait pas.
 *
 * Le message nomme donc la cause probable ET le remède.
 */
export const MESSAGE_FICHIER_VIDE = 'Le fichier reçu est vide (0 octet). S’il est stocké dans '
  + 'OneDrive, Google Drive ou iCloud, téléchargez-le d’abord sur votre appareil, puis réessayez.';

/**
 * Message d'un LibreOffice qui n'a pas rendu la main avant son délai.
 *
 * Le cas est rare, mais accuser le document sans rien proposer n'aide personne : le visiteur
 * doit savoir quoi faire.
 *
 * Statut 422 et non 504 : le navigateur REJOUE automatiquement un 504, ce qui relancerait
 * trois minutes de calcul sur le même document pour le même résultat.
 */
export const MESSAGE_LIBREOFFICE_DELAI = 'La conversion n’a pas abouti en 3 minutes : ce document '
  + 'est trop long ou trop complexe pour notre serveur. Ouvrez-le dans Word ou LibreOffice et '
  + 'utilisez « Enregistrer sous » ou « Exporter » dans le format voulu.';

/** Vrai quand `execFile` a tué le processus parce que son délai était écoulé. */
export function estDelaiDepasse(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { killed?: boolean }).killed);
}
