/**
 * Message commun aux services de tamponnage serveur (filigrane, numérotation, en-tête/pied)
 * lorsqu'un texte contient des caractères non encodables par les StandardFonts pdf-lib
 * (WinAnsi uniquement : arabe, CJK, cyrillique, turc İ…). L'éditeur visuel côté client
 * gère ces alphabets via rastérisation — on y oriente l'utilisateur.
 */
export const NON_LATIN_MESSAGE =
  'Le texte contient des caractères non latins non pris en charge par cet outil. Utilisez l’éditeur visuel (bouton « Éditeur ») qui gère tous les alphabets.';
