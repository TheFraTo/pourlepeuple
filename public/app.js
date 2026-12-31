// pourlepeuple.fr — frontend Vanilla JS (zéro dépendance).
// Les pages (accueil + pages outils) sont rendues côté serveur pour le SEO.
// Ce script monte uniquement le WIDGET interactif dans #view[data-tool].

const TOOLS = [
  { id: 'pdf-merge', endpoint: '/api/pdf/merge', accept: 'application/pdf,.pdf', multiple: true, min: 2, options: [], outName: 'fusion.pdf' },
  { id: 'pdf-split', endpoint: '/api/pdf/split', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'ranges', label: 'Pages à extraire', type: 'text', placeholder: '1-3,5,8-', required: true },
  ], outName: 'extrait.pdf' },
  { id: 'pdf-compress', endpoint: '/api/pdf/compress', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'profile', label: 'Qualité / compression', type: 'select', default: 'ebook', choices: [
      ['ebook', 'Standard (ebook)'], ['screen', 'Maximale (web)'], ['printer', 'Impression'], ['prepress', 'Pré-presse (haute qualité)'],
    ] },
  ], outName: 'compresse.pdf' },
  { id: 'img-compress', endpoint: '/api/image/compress', accept: 'image/*', multiple: false, options: [
    { name: 'quality', label: 'Qualité', type: 'range', min: 1, max: 100, default: 80 },
  ], outName: 'compresse' },
  { id: 'img-convert', endpoint: '/api/image/convert', accept: 'image/*', multiple: false, options: [
    { name: 'format', label: 'Format de sortie', type: 'select', default: 'jpg', choices: [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']] },
  ], outName: 'converti' },
  { id: 'img-resize', endpoint: '/api/image/resize', accept: 'image/*', multiple: false, options: [
    { name: 'width', label: 'Largeur (px)', type: 'number', placeholder: 'ex. 1280' },
    { name: 'height', label: 'Hauteur (px)', type: 'number', placeholder: 'ex. 720' },
    { name: 'percent', label: 'Ou échelle (%)', type: 'number', placeholder: 'ex. 50' },
    { name: 'fit', label: 'Ajustement', type: 'select', default: 'inside', choices: [
      ['inside', 'Contenir (inside)'], ['cover', 'Remplir/recadrer (cover)'], ['contain', 'Lettrebox (contain)'], ['fill', 'Étirer (fill)'], ['outside', 'Couvrir (outside)'],
    ] },
  ], outName: 'redimensionne' },

  // — PDF —
  { id: 'pdf-split-all', endpoint: '/api/pdf/split-all', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'pages.zip' },
  { id: 'pdf-rotate', endpoint: '/api/pdf/rotate', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'angle', label: 'Angle', type: 'select', default: '90', choices: [['90', '90° horaire'], ['180', '180°'], ['270', '270° anti-horaire']] },
    { name: 'ranges', label: 'Pages (optionnel)', type: 'text', placeholder: 'toutes ; ou 1-3,5' },
  ], outName: 'pivote.pdf' },
  { id: 'pdf-crop', endpoint: '/api/pdf/crop', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'top', label: 'Marge haut (pt)', type: 'number', placeholder: '0' },
    { name: 'bottom', label: 'Marge bas (pt)', type: 'number', placeholder: '0' },
    { name: 'left', label: 'Marge gauche (pt)', type: 'number', placeholder: '0' },
    { name: 'right', label: 'Marge droite (pt)', type: 'number', placeholder: '0' },
  ], outName: 'rogne.pdf' },
  { id: 'pdf-page-numbers', endpoint: '/api/pdf/page-numbers', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'position', label: 'Position', type: 'select', default: 'bottom-center', choices: [['bottom-center', 'Bas centre'], ['bottom-right', 'Bas droite'], ['bottom-left', 'Bas gauche'], ['top-center', 'Haut centre'], ['top-right', 'Haut droite'], ['top-left', 'Haut gauche']] },
    { name: 'format', label: 'Format', type: 'select', default: '{n}', choices: [['{n}', '1, 2, 3…'], ['{n}/{total}', '1 / N']] },
    { name: 'size', label: 'Taille (pt)', type: 'number', placeholder: '12' },
    { name: 'startFrom', label: 'Démarrer à', type: 'number', placeholder: '1' },
  ], outName: 'numerote.pdf' },
  { id: 'pdf-watermark', endpoint: '/api/pdf/watermark', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'text', label: 'Texte', type: 'text', placeholder: 'CONFIDENTIEL', required: true },
    { name: 'opacity', label: 'Opacité', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
    { name: 'size', label: 'Taille (pt, optionnel)', type: 'number', placeholder: 'auto' },
  ], outName: 'filigrane.pdf' },
  { id: 'pdf-organize', endpoint: '/api/pdf/organize', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'order', label: 'Ordre des pages', type: 'text', placeholder: '3,1,2 (page omise = supprimée)', required: true },
  ], outName: 'organise.pdf' },
  { id: 'pdf-from-images', endpoint: '/api/pdf/from-images', accept: 'image/*', multiple: true, min: 1, options: [], outName: 'images.pdf' },

  // — PDF —
  { id: 'pdf-to-images', endpoint: '/api/pdf/to-images', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'dpi', label: 'Résolution (DPI)', type: 'number', placeholder: '150' },
    { name: 'quality', label: 'Qualité JPG', type: 'range', min: 1, max: 100, step: 1, default: 90 },
  ], outName: 'images.zip' },
  { id: 'pdf-pdfa', endpoint: '/api/pdf/pdfa', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'pdfa.pdf' },
  { id: 'pdf-repair', endpoint: '/api/pdf/repair', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'repare.pdf' },

  // — PDF —
  { id: 'pdf-protect', endpoint: '/api/pdf/protect', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'password', label: 'Mot de passe', type: 'password', placeholder: 'mot de passe', required: true },
  ], outName: 'protege.pdf' },
  { id: 'pdf-unlock', endpoint: '/api/pdf/unlock', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'password', label: 'Mot de passe actuel', type: 'password', placeholder: 'mot de passe du PDF', required: true },
  ], outName: 'deverrouille.pdf' },

  // — PDF —
  { id: 'pdf-from-office', endpoint: '/api/pdf/from-office', accept: '.doc,.docx,.odt,.rtf,.txt,.ppt,.pptx,.odp,.xls,.xlsx,.ods,.csv', multiple: false, options: [], outName: 'converti.pdf' },
  { id: 'pdf-ocr', endpoint: '/api/pdf/ocr', accept: 'image/*,application/pdf,.pdf', multiple: false, options: [
    { name: 'lang', label: 'Langue', type: 'select', default: 'eng', choices: [['eng', 'Anglais'], ['fra', 'Français'], ['eng+fra', 'Anglais + Français'], ['deu', 'Allemand'], ['spa', 'Espagnol']] },
  ], outName: 'ocr.pdf' },

  // — PDF —
  { id: 'pdf-to-pptx', endpoint: '/api/pdf/to-pptx', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'dpi', label: 'Finesse du rendu (ppp)', type: 'select', default: '150', choices: [['110', 'Légère — fichier plus petit'], ['150', 'Standard'], ['220', 'Fine — projection grand écran']] },
  ], outName: 'presentation.pptx' },
  { id: 'pdf-to-office', endpoint: '/api/pdf/to-office', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'format', label: 'Format de sortie', type: 'select', default: 'docx', choices: [['docx', 'Word (.docx)'], ['odt', 'OpenDocument (.odt)'], ['rtf', 'RTF'], ['txt', 'Texte brut']] },
  ], outName: 'converti.docx' },
  { id: 'pdf-compare', endpoint: '/api/pdf/compare', accept: 'application/pdf,.pdf', multiple: true, min: 2, options: [], outName: 'comparaison.pdf' },
  { id: 'pdf-from-html', endpoint: '/api/pdf/from-html', noFile: true, options: [
    { name: 'url', label: 'URL de la page', type: 'text', placeholder: 'https://exemple.fr', required: true },
  ], outName: 'page.pdf' },
  { id: 'pdf-fill-form', endpoint: '/api/pdf/fill-form', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'fields', label: 'Champs (JSON {nom: valeur})', type: 'textarea', placeholder: '{"nom":"Dupont","accepte":true}', required: true },
    { name: 'flatten', label: 'Aplatir (non modifiable)', type: 'select', default: '', choices: [['', 'Non'], ['1', 'Oui']] },
  ], outName: 'formulaire.pdf' },
  { id: 'pdf-sign', endpoint: '/api/pdf/sign', accept: 'application/pdf,.pdf,image/*', multiple: true, min: 2, options: [
    { name: 'position', label: 'Position', type: 'select', default: 'bottom-right', choices: [['bottom-right', 'Bas droite'], ['bottom-left', 'Bas gauche'], ['top-right', 'Haut droite'], ['top-left', 'Haut gauche'], ['center', 'Centre']] },
    { name: 'page', label: 'Page (défaut : dernière)', type: 'number', placeholder: 'ex. 1' },
    { name: 'width', label: 'Largeur signature (pt)', type: 'number', placeholder: '150' },
    { name: 'date', label: 'Ajouter la date', type: 'select', default: '', choices: [['', 'Non'], ['1', 'Oui']] },
  ], outName: 'signe.pdf' },

  // — Image —
  { id: 'img-crop', endpoint: '/api/image/crop', accept: 'image/*', multiple: false, options: [
    { name: 'left', label: 'X (px)', type: 'number', placeholder: '0' },
    { name: 'top', label: 'Y (px)', type: 'number', placeholder: '0' },
    { name: 'width', label: 'Largeur (px)', type: 'number', placeholder: 'ex. 600', required: true },
    { name: 'height', label: 'Hauteur (px)', type: 'number', placeholder: 'ex. 400', required: true },
  ], outName: 'recadre' },
  { id: 'img-rotate', endpoint: '/api/image/rotate', accept: 'image/*', multiple: false, options: [
    { name: 'angle', label: 'Angle', type: 'select', default: '90', choices: [['90', '90° horaire'], ['180', '180°'], ['270', '270° anti-horaire']] },
  ], outName: 'pivote' },
  { id: 'img-watermark', endpoint: '/api/image/watermark', accept: 'image/*', multiple: false, options: [
    { name: 'text', label: 'Texte', type: 'text', placeholder: '© pourlepeuple.fr', required: true },
    { name: 'opacity', label: 'Opacité', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4 },
    { name: 'size', label: 'Taille (px, optionnel)', type: 'number', placeholder: 'auto' },
    { name: 'color', label: 'Couleur', type: 'text', placeholder: '#ffffff' },
  ], outName: 'filigrane' },
  { id: 'img-meme', endpoint: '/api/image/meme', accept: 'image/*', multiple: false, options: [
    { name: 'top', label: 'Texte du haut', type: 'text', placeholder: 'QUAND TU...' },
    { name: 'bottom', label: 'Texte du bas', type: 'text', placeholder: '...ÇA MARCHE' },
  ], outName: 'meme' },

  // — Image —
  { id: 'img-to-gif', endpoint: '/api/image/to-gif', accept: 'image/*', multiple: true, min: 2, options: [
    { name: 'delay', label: 'Durée par image (ms)', type: 'number', placeholder: '500' },
    { name: 'width', label: 'Largeur (px, optionnel)', type: 'number', placeholder: 'auto' },
  ], outName: 'anime.gif' },
  { id: 'img-from-html', endpoint: '/api/image/from-html', noFile: true, options: [
    { name: 'url', label: 'URL de la page', type: 'text', placeholder: 'https://exemple.fr', required: true },
    { name: 'format', label: 'Format', type: 'select', default: 'jpg', choices: [['jpg', 'JPG'], ['png', 'PNG']] },
  ], outName: 'page' },
  { id: 'img-raw', endpoint: '/api/image/raw-to-jpg', accept: '.cr2,.cr3,.nef,.arw,.dng,.raf,.rw2,.orf,.pef,.srw,.x3f,.3fr,.kdc', multiple: false, options: [
    { name: 'quality', label: 'Qualité JPG', type: 'range', min: 1, max: 100, step: 1, default: 90 },
  ], outName: 'converti.jpg' },
  { id: 'img-remove-bg', endpoint: '/api/image/remove-bg', accept: 'image/*', multiple: false, options: [], outName: 'sans-fond.png' },

  // — X5.1 PDF —
  { id: 'pdf-reverse', endpoint: '/api/pdf/reverse', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'inverse.pdf' },
  { id: 'pdf-even-odd', endpoint: '/api/pdf/even-odd', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'which', label: 'Pages à extraire', type: 'select', default: 'odd', choices: [['odd', 'Impaires (1, 3, 5…)'], ['even', 'Paires (2, 4, 6…)']] },
  ], outName: 'pages.pdf' },
  { id: 'pdf-duplicate', endpoint: '/api/pdf/duplicate', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'times', label: 'Répétitions par page', type: 'number', placeholder: '2', default: 2 },
  ], outName: 'duplique.pdf' },
  { id: 'pdf-add-blank', endpoint: '/api/pdf/add-blank', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'position', label: 'Position (n° de page, vide = à la fin)', type: 'number', placeholder: 'à la fin' },
  ], outName: 'avec-page-blanche.pdf' },
  { id: 'pdf-insert', endpoint: '/api/pdf/insert', accept: 'application/pdf,.pdf', multiple: true, min: 2, options: [
    { name: 'afterPage', label: 'Insérer après la page (0 = au début)', type: 'number', placeholder: '0' },
  ], outName: 'insere.pdf' },
  { id: 'pdf-strip-metadata', endpoint: '/api/pdf/strip-metadata', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'sans-metadonnees.pdf' },
  { id: 'pdf-flatten', endpoint: '/api/pdf/flatten', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'aplati.pdf' },

  // — X5.1 PDF —
  { id: 'pdf-nup', endpoint: '/api/pdf/n-up', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'n', label: 'Pages par feuille', type: 'select', default: '2', choices: [['2', '2 par feuille'], ['4', '4 par feuille'], ['6', '6 par feuille'], ['9', '9 par feuille']] },
  ], outName: 'pages-par-feuille.pdf' },
  { id: 'pdf-booklet', endpoint: '/api/pdf/booklet', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'livret.pdf' },
  { id: 'pdf-header-footer', endpoint: '/api/pdf/header-footer', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'header', label: 'En-tête (optionnel)', type: 'text', placeholder: 'Texte en haut' },
    { name: 'footer', label: 'Pied de page (optionnel)', type: 'text', placeholder: 'Texte en bas' },
    { name: 'size', label: 'Taille (pt)', type: 'number', placeholder: '10' },
  ], outName: 'entete-pied.pdf' },
  { id: 'pdf-bates', endpoint: '/api/pdf/bates', accept: 'application/pdf,.pdf', multiple: false, options: [
    { name: 'prefix', label: 'Préfixe', type: 'text', placeholder: 'ABC-' },
    { name: 'start', label: 'Numéro de départ', type: 'number', placeholder: '1' },
    { name: 'digits', label: 'Nombre de chiffres', type: 'number', placeholder: '6' },
  ], outName: 'bates.pdf' },

  // — X5.1 PDF —
  { id: 'pdf-extract-text', endpoint: '/api/pdf/extract-text', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'texte.txt' },
  { id: 'pdf-to-markdown', endpoint: '/api/pdf/to-markdown', accept: 'application/pdf,.pdf', multiple: false, options: [], outName: 'document.md' },
  { id: 'pdf-attach', endpoint: '/api/pdf/attach', accept: '', multiple: true, min: 2, options: [], outName: 'avec-piece-jointe.pdf' },

  // — X5.2 Image (filtres couleur) —
  { id: 'img-grayscale', endpoint: '/api/image/grayscale', accept: 'image/*', multiple: false, options: [], outName: 'noir-et-blanc' },
  { id: 'img-sepia', endpoint: '/api/image/sepia', accept: 'image/*', multiple: false, options: [], outName: 'sepia' },
  { id: 'img-invert', endpoint: '/api/image/invert', accept: 'image/*', multiple: false, options: [], outName: 'negatif' },
  { id: 'img-normalize', endpoint: '/api/image/normalize', accept: 'image/*', multiple: false, options: [], outName: 'normalise' },
  { id: 'img-threshold', endpoint: '/api/image/threshold', accept: 'image/*', multiple: false, options: [
    { name: 'threshold', label: 'Seuil (1-255)', type: 'range', min: 1, max: 255, default: 128 },
  ], outName: 'seuil' },
  { id: 'img-tint', endpoint: '/api/image/tint', accept: 'image/*', multiple: false, options: [
    { name: 'color', label: 'Couleur', type: 'text', placeholder: '#e6b45a' },
  ], outName: 'teinte' },
  { id: 'img-adjust', endpoint: '/api/image/adjust', accept: 'image/*', multiple: false, options: [
    { name: 'brightness', label: 'Luminosité (1 = inchangé)', type: 'range', min: 0.2, max: 2, step: 0.05, default: 1 },
    { name: 'contrast', label: 'Contraste (1 = inchangé)', type: 'range', min: 0.2, max: 2, step: 0.05, default: 1 },
    { name: 'saturation', label: 'Saturation (1 = inchangé)', type: 'range', min: 0, max: 2, step: 0.05, default: 1 },
    { name: 'hue', label: 'Teinte (°)', type: 'number', placeholder: '0' },
    { name: 'gamma', label: 'Gamma (1-3)', type: 'range', min: 1, max: 3, step: 0.05, default: 1 },
  ], outName: 'ajuste' },

  // — X5.2 Image (lots B/C/D) —
  { id: 'img-blur', endpoint: '/api/image/blur', accept: 'image/*', multiple: false, options: [
    { name: 'sigma', label: 'Intensité du flou', type: 'range', min: 0.3, max: 50, step: 0.3, default: 6 },
  ], outName: 'flou' },
  { id: 'img-sharpen', endpoint: '/api/image/sharpen', accept: 'image/*', multiple: false, options: [
    { name: 'sigma', label: 'Intensité', type: 'range', min: 0.3, max: 10, step: 0.1, default: 2 },
  ], outName: 'nettete' },
  { id: 'img-median', endpoint: '/api/image/median', accept: 'image/*', multiple: false, options: [
    { name: 'size', label: 'Taille du voisinage', type: 'range', min: 1, max: 15, step: 1, default: 3 },
  ], outName: 'median' },
  { id: 'img-pixelate', endpoint: '/api/image/pixelate', accept: 'image/*', multiple: false, options: [
    { name: 'blocks', label: 'Finesse (petit = gros pixels)', type: 'range', min: 4, max: 200, step: 1, default: 24 },
  ], outName: 'pixelise' },
  { id: 'img-blur-region', endpoint: '/api/image/blur-region', accept: 'image/*', multiple: false, options: [
    { name: 'x', label: 'X (px)', type: 'number', placeholder: '0' },
    { name: 'y', label: 'Y (px)', type: 'number', placeholder: '0' },
    { name: 'w', label: 'Largeur (px)', type: 'number', placeholder: 'auto' },
    { name: 'h', label: 'Hauteur (px)', type: 'number', placeholder: 'auto' },
    { name: 'sigma', label: 'Intensité du flou', type: 'range', min: 1, max: 60, step: 1, default: 12 },
  ], outName: 'flou-zone' },
  { id: 'img-mirror', endpoint: '/api/image/mirror', accept: 'image/*', multiple: false, options: [
    { name: 'dir', label: 'Sens', type: 'select', default: 'horizontal', choices: [['horizontal', 'Horizontal'], ['vertical', 'Vertical']] },
  ], outName: 'miroir' },
  { id: 'img-border', endpoint: '/api/image/border', accept: 'image/*', multiple: false, options: [
    { name: 'width', label: 'Épaisseur (px)', type: 'number', placeholder: '24' },
    { name: 'color', label: 'Couleur (ou « transparent »)', type: 'text', placeholder: '#000000' },
  ], outName: 'bordure' },
  { id: 'img-rounded', endpoint: '/api/image/rounded', accept: 'image/*', multiple: false, options: [
    { name: 'radius', label: 'Rayon des coins (px)', type: 'number', placeholder: 'auto' },
  ], outName: 'coins-arrondis' },
  { id: 'img-trim', endpoint: '/api/image/trim', accept: 'image/*', multiple: false, options: [], outName: 'rogne' },
  { id: 'img-flatten-transparency', endpoint: '/api/image/flatten-transparency', accept: 'image/*', multiple: false, options: [
    { name: 'color', label: 'Couleur de fond', type: 'text', placeholder: '#ffffff' },
  ], outName: 'fond-aplati' },
  { id: 'img-extract-channel', endpoint: '/api/image/extract-channel', accept: 'image/*', multiple: false, options: [
    { name: 'channel', label: 'Canal', type: 'select', default: 'red', choices: [['red', 'Rouge'], ['green', 'Vert'], ['blue', 'Bleu'], ['alpha', 'Alpha (transparence)']] },
  ], outName: 'canal' },
  { id: 'img-replace-color', endpoint: '/api/image/replace-color', accept: 'image/*', multiple: false, options: [
    { name: 'from', label: 'Couleur à remplacer', type: 'text', placeholder: '#ffffff' },
    { name: 'tolerance', label: 'Tolérance (0-255)', type: 'range', min: 0, max: 255, step: 1, default: 30 },
    { name: 'to', label: 'Nouvelle couleur', type: 'text', placeholder: '#000000' },
    { name: 'transparent', label: 'Rendre transparent à la place', type: 'select', default: '', choices: [['', 'Non'], ['1', 'Oui']] },
  ], outName: 'couleur-remplacee' },

  // — X5.2 Image (lots E/F/G) —
  { id: 'img-favicon', endpoint: '/api/image/favicon', accept: 'image/*', multiple: false, options: [], outName: 'favicon.zip' },
  { id: 'img-app-icons', endpoint: '/api/image/app-icons', accept: 'image/*', multiple: false, options: [], outName: 'app-icons.zip' },
  { id: 'img-social-crops', endpoint: '/api/image/social-crops', accept: 'image/*', multiple: false, options: [], outName: 'reseaux-sociaux.zip' },
  { id: 'img-contact-sheet', endpoint: '/api/image/contact-sheet', accept: 'image/*', multiple: true, min: 1, options: [
    { name: 'cols', label: 'Colonnes', type: 'number', placeholder: '4' },
    { name: 'thumb', label: 'Taille des vignettes (px)', type: 'number', placeholder: '220' },
  ], outName: 'planche-contact.png' },
  { id: 'img-sprite', endpoint: '/api/image/sprite', accept: 'image/*', multiple: true, min: 1, options: [
    { name: 'size', label: 'Taille des tuiles (px)', type: 'number', placeholder: '64' },
  ], outName: 'sprite.zip' },
  { id: 'img-palette', endpoint: '/api/image/palette', accept: 'image/*', multiple: false, info: true, options: [], outName: 'palette.png' },
  { id: 'img-histogram', endpoint: '/api/image/histogram', accept: 'image/*', multiple: false, info: true, options: [], outName: 'histogramme.png' },
  { id: 'img-base64', endpoint: '/api/image/base64', accept: 'image/*', multiple: false, info: true, options: [], outName: 'base64.txt' },
  { id: 'img-optimize', endpoint: '/api/image/optimize', accept: 'image/*', multiple: false, options: [], outName: 'optimise' },
  { id: 'img-daltonism', endpoint: '/api/image/daltonism', accept: 'image/*', multiple: false, options: [
    { name: 'type', label: 'Type de daltonisme', type: 'select', default: 'deuteranopia', choices: [['deuteranopia', 'Deutéranopie (vert)'], ['protanopia', 'Protanopie (rouge)'], ['tritanopia', 'Tritanopie (bleu)']] },
  ], outName: 'daltonisme' },
  { id: 'img-lqip', endpoint: '/api/image/lqip', accept: 'image/*', multiple: false, options: [], outName: 'lqip.txt' },

  // — X5.3 QR & codes-barres —
  { id: 'qr-generate', endpoint: '/api/qr/generate', noFile: true, options: [
    { name: 'text', label: 'Contenu (URL, texte, Wi-Fi, vCard…)', type: 'textarea', placeholder: 'https://pourlepeuple.fr', required: true },
    { name: 'fg', label: 'Couleur des modules', type: 'text', placeholder: '#000000' },
    { name: 'bg', label: 'Couleur de fond', type: 'text', placeholder: '#ffffff' },
    { name: 'size', label: 'Taille (px)', type: 'number', placeholder: '512' },
    { name: 'margin', label: 'Marge (modules)', type: 'number', placeholder: '2' },
  ], outName: 'qrcode.png' },
  { id: 'qr-barcode', endpoint: '/api/qr/barcode', noFile: true, options: [
    { name: 'text', label: 'Données', type: 'text', placeholder: '3760123456784', required: true },
    { name: 'type', label: 'Format', type: 'select', default: 'code128', choices: [['code128', 'Code 128'], ['ean13', 'EAN-13'], ['ean8', 'EAN-8'], ['upca', 'UPC-A'], ['code39', 'Code 39'], ['itf14', 'ITF-14'], ['isbn', 'ISBN'], ['datamatrix', 'Data Matrix'], ['pdf417', 'PDF417']] },
    { name: 'scale', label: 'Échelle', type: 'number', placeholder: '3' },
    { name: 'height', label: 'Hauteur', type: 'number', placeholder: '12' },
  ], outName: 'code-barres.png' },
  { id: 'qr-read', endpoint: '/api/qr/read', accept: 'image/*', multiple: false, info: true, options: [], outName: 'qr-decode.txt' },

  // — X5.4 Confidentialité —
  { id: 'priv-strip-exif', endpoint: '/api/confidentialite/strip-exif', accept: 'image/*', multiple: false, options: [], outName: 'sans-metadonnees' },
  { id: 'priv-exif', endpoint: '/api/confidentialite/exif', accept: 'image/*', multiple: false, info: true, options: [], outName: 'exif.txt' },
  { id: 'priv-hash', endpoint: '/api/confidentialite/hash', accept: '', multiple: false, info: true, options: [], outName: 'empreintes.txt' },
  { id: 'priv-filetype', endpoint: '/api/confidentialite/file-type', accept: '', multiple: false, info: true, options: [], outName: 'type-fichier.txt' },
  { id: 'priv-password', endpoint: '/api/confidentialite/password', noFile: true, info: true, options: [
    { name: 'length', label: 'Longueur', type: 'number', placeholder: '20' },
    { name: 'count', label: 'Nombre de mots de passe', type: 'number', placeholder: '5' },
    { name: 'symbols', label: 'Inclure des symboles', type: 'select', default: '1', choices: [['1', 'Oui'], ['0', 'Non']] },
  ], outName: 'mots-de-passe.txt' },
  { id: 'priv-redact', endpoint: '/api/confidentialite/redact', accept: 'image/*', multiple: false, options: [
    { name: 'regions', label: 'Zones à masquer (JSON)', type: 'textarea', placeholder: '[{"x":10,"y":10,"w":120,"h":40}]', required: true },
  ], outName: 'caviarde' },

  // — X5.5 Documents & texte —
  { id: 'doc-md-pdf', endpoint: '/api/documents/md-to-pdf', accept: '.md,.markdown,.txt,text/markdown', multiple: false, options: [], outName: 'document.pdf' },
  { id: 'doc-md-docx', endpoint: '/api/documents/md-to-docx', accept: '.md,.markdown,.txt,text/markdown', multiple: false, options: [], outName: 'document.docx' },
  { id: 'doc-md-epub', endpoint: '/api/documents/md-to-epub', accept: '.md,.markdown,.txt,text/markdown', multiple: false, options: [], outName: 'document.epub' },
  { id: 'doc-md-html', endpoint: '/api/documents/md-to-html', accept: '.md,.markdown,.txt,text/markdown', multiple: false, options: [], outName: 'document.html' },
  { id: 'doc-convert', endpoint: '/api/documents/convert', accept: '.md,.markdown,.html,.htm,.docx,.odt,.rtf,.epub,.txt,.tex,.rst', multiple: false, options: [
    { name: 'target', label: 'Format de sortie', type: 'select', default: 'html', choices: [['html', 'HTML'], ['docx', 'Word (.docx)'], ['odt', 'OpenDocument (.odt)'], ['rtf', 'RTF'], ['epub', 'ePub'], ['md', 'Markdown'], ['txt', 'Texte brut']] },
  ], outName: 'document' },
  { id: 'doc-csv-excel', endpoint: '/api/documents/csv-to-excel', accept: '.csv,text/csv', multiple: false, options: [], outName: 'tableur.xlsx' },
  { id: 'doc-excel-json', endpoint: '/api/documents/excel-to-json', accept: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', multiple: false, options: [], outName: 'donnees.json' },
  { id: 'doc-json-excel', endpoint: '/api/documents/json-to-excel', accept: '.json,application/json', multiple: false, options: [], outName: 'tableur.xlsx' },
  { id: 'doc-count', endpoint: '/api/documents/count', accept: '.txt,.md,text/plain', multiple: false, info: true, options: [], outName: 'statistiques.txt' },
  { id: 'doc-case', endpoint: '/api/documents/case', accept: '.txt,.md,text/plain', multiple: false, options: [
    { name: 'mode', label: 'Transformation', type: 'select', default: 'upper', choices: [['upper', 'MAJUSCULES'], ['lower', 'minuscules'], ['title', 'Titre (Chaque Mot)'], ['sentence', 'Phrase (Première lettre)']] },
  ], outName: 'texte.txt' },
  { id: 'doc-diff', endpoint: '/api/documents/diff', accept: '.txt,.md,text/plain', multiple: true, min: 2, options: [], outName: 'diff.txt' },

  // — X5.6 Audio —
  { id: 'audio-convert', endpoint: '/api/audio/convert', accept: 'audio/*', multiple: false, options: [
    { name: 'format', label: 'Format de sortie', type: 'select', default: 'mp3', choices: [['mp3', 'MP3'], ['wav', 'WAV'], ['ogg', 'OGG'], ['flac', 'FLAC'], ['aac', 'AAC'], ['opus', 'Opus'], ['m4a', 'M4A']] },
  ], outName: 'audio' },
  { id: 'audio-compress', endpoint: '/api/audio/compress', accept: 'audio/*', multiple: false, options: [
    { name: 'bitrate', label: 'Débit (kbps)', type: 'select', default: '96', choices: [['64', '64 kbps'], ['96', '96 kbps'], ['128', '128 kbps'], ['160', '160 kbps'], ['192', '192 kbps'], ['256', '256 kbps']] },
  ], outName: 'audio-compresse.mp3' },
  { id: 'audio-extract', endpoint: '/api/audio/extract', accept: 'video/*', multiple: false, options: [
    { name: 'format', label: 'Format audio', type: 'select', default: 'mp3', choices: [['mp3', 'MP3'], ['wav', 'WAV'], ['ogg', 'OGG'], ['aac', 'AAC'], ['opus', 'Opus'], ['m4a', 'M4A']] },
  ], outName: 'audio' },
];

const byId = (id) => TOOLS.find((t) => t.id === id);

// ---------- i18n du widget (selon la langue de la page) ----------
const LANG = (document.documentElement.lang || 'fr').slice(0, 2);
const W_STR = {
  fr: {
    drag: 'Glissez vos fichiers ici', browse: 'ou cliquez pour parcourir (un ou plusieurs fichiers)', process: 'Traiter',
    remove: 'retirer', selected: (n) => `${n} fichier(s) sélectionné(s)`, required: 'Veuillez renseigner les champs requis.',
    netErr: 'L’envoi a été interrompu. Vérifiez votre connexion et réessayez : rien n’a été traité.', errStatus: (s) => `Erreur ${s}`, uploading: 'Envoi…',
    localProc: 'Traitement sur votre appareil…', doneLocal: (n, t) => `✓ Terminé sur votre appareil — <strong>${n}</strong> (${t}) téléchargé. Aucun fichier n’a été envoyé.`,
    sending: (f, t, d, r) => `Envoi… ${f} / ${t} · ${d}/s${r}`, remaining: (r) => ` · il reste ${r}`, remainingMin: (m, s2) => ` · il reste ${m} min ${s2} s`,
    processing: 'Traitement en cours…', done: (n, s) => `✓ Terminé — <strong>${n}</strong> (${s}) téléchargé.`,
    processingFor: (s) => `Traitement en cours… ${s} s`, stillWorking: ' · le serveur travaille encore, gardez cette page ouverte.',
    emptyFile: (n) => `Fichier vide (0 octet), non ajouté : ${n}. Si un fichier est stocké dans OneDrive, Google Drive ou iCloud, téléchargez-le d’abord sur votre appareil.`,
    batch: (n) => `Traitement par lot — ${n} fichiers`, dl: 'téléchargé', processed: (ok, n) => `${ok}/${n} fichier(s) traité(s).`,
    retrying: (n, t) => `Échec réseau — nouvelle tentative ${n}/${t}…`,
    retryIn: (s) => `Connexion perdue — nouvelle tentative dans ${s} s…`,
    notTried: 'non tenté (réseau indisponible)', cancel: 'Annuler',
    canceled: 'Envoi arrêté. Rien n’a été téléchargé.',
    rename: 'Nom du fichier téléchargé (facultatif)',
    renameHint: 'Laissez vide pour garder le nom proposé. L’extension est ajoutée automatiquement.',
    renameBatch: 'Plusieurs fichiers : chaque résultat garde le nom de son fichier d’origine.',
    res: {
      result: 'Résultat', copy: 'Copier', copied: 'Copié ✓', download: 'Télécharger', open: 'Ouvrir le lien',
      empty: 'Aucun résultat.', qrNone: 'Aucun QR code détecté dans l’image.', exifNone: 'Aucune métadonnée EXIF (image déjà nettoyée, ou format sans EXIF).',
      gpsWarn: 'Position GPS révélée', mismatch: 'Incohérence : l’extension annoncée ne correspond pas au contenu réel.',
      filename: 'Fichier', size: 'Taille', claimedExt: 'Extension annoncée', detectedType: 'Type réel détecté', typeUnknown: 'Type réel : non reconnu (texte brut, ou format non binaire).',
      characters: 'Caractères', charactersNoSpaces: 'Caractères (sans espaces)', words: 'Mots', lines: 'Lignes', paragraphs: 'Paragraphes',
      passwords: 'Mots de passe', colorsCopied: 'Couleurs', bytes: 'octets',
    },
  },
  en: {
    drag: 'Drag your files here', browse: 'or click to browse (one or more files)', process: 'Process',
    remove: 'remove', selected: (n) => `${n} file(s) selected`, required: 'Please fill in the required fields.',
    netErr: 'The upload was interrupted. Check your connection and try again: nothing was processed.', errStatus: (s) => `Error ${s}`, uploading: 'Uploading…',
    localProc: 'Processing on your device…', doneLocal: (n, t) => `✓ Done on your device — <strong>${n}</strong> (${t}) downloaded. No file was uploaded.`,
    sending: (f, t, d, r) => `Uploading… ${f} / ${t} · ${d}/s${r}`, remaining: (r) => ` · ${r} left`, remainingMin: (m, s2) => ` · ${m} min ${s2} s left`,
    processing: 'Processing…', done: (n, s) => `✓ Done — <strong>${n}</strong> (${s}) downloaded.`,
    processingFor: (s) => `Processing… ${s} s`, stillWorking: ' · the server is still working, keep this page open.',
    emptyFile: (n) => `Empty file (0 bytes), not added: ${n}. If a file is stored in OneDrive, Google Drive or iCloud, download it to your device first.`,
    batch: (n) => `Batch processing — ${n} files`, dl: 'downloaded', processed: (ok, n) => `${ok}/${n} file(s) processed.`,
    retrying: (n, t) => `Network failure — retrying ${n}/${t}…`,
    retryIn: (s) => `Connection lost — retrying in ${s} s…`,
    notTried: 'not attempted (network unavailable)', cancel: 'Cancel',
    canceled: 'Upload stopped. Nothing was downloaded.',
    rename: 'Downloaded file name (optional)',
    renameHint: 'Leave empty to keep the suggested name. The extension is added automatically.',
    renameBatch: 'Several files: each result keeps the name of its source file.',
    res: {
      result: 'Result', copy: 'Copy', copied: 'Copied ✓', download: 'Download', open: 'Open link',
      empty: 'No result.', qrNone: 'No QR code detected in the image.', exifNone: 'No EXIF metadata (image already cleaned, or format without EXIF).',
      gpsWarn: 'GPS location revealed', mismatch: 'Mismatch: the declared extension does not match the actual content.',
      filename: 'File', size: 'Size', claimedExt: 'Declared extension', detectedType: 'Detected real type', typeUnknown: 'Real type: not recognized (plain text, or non-binary format).',
      characters: 'Characters', charactersNoSpaces: 'Characters (no spaces)', words: 'Words', lines: 'Lines', paragraphs: 'Paragraphs',
      passwords: 'Passwords', colorsCopied: 'Colors', bytes: 'bytes',
    },
  },
  es: {
    drag: 'Arrastra tus archivos aquí', browse: 'o haz clic para explorar (uno o varios archivos)', process: 'Procesar',
    remove: 'quitar', selected: (n) => `${n} archivo(s) seleccionado(s)`, required: 'Por favor, completa los campos obligatorios.',
    netErr: 'El envío se interrumpió. Compruebe su conexión e inténtelo de nuevo: no se ha procesado nada.', errStatus: (s) => `Error ${s}`, uploading: 'Enviando…',
    localProc: 'Procesando en su dispositivo…', doneLocal: (n, t) => `✓ Hecho en su dispositivo — <strong>${n}</strong> (${t}) descargado. No se envió ningún archivo.`,
    sending: (f, t, d, r) => `Enviando… ${f} / ${t} · ${d}/s${r}`, remaining: (r) => ` · quedan ${r}`, remainingMin: (m, s2) => ` · quedan ${m} min ${s2} s`,
    processing: 'Procesando…', done: (n, s) => `✓ Listo — <strong>${n}</strong> (${s}) descargado.`,
    processingFor: (s) => `Procesando… ${s} s`, stillWorking: ' · el servidor sigue trabajando, mantén esta página abierta.',
    emptyFile: (n) => `Archivo vacío (0 bytes), no añadido: ${n}. Si un archivo está en OneDrive, Google Drive o iCloud, descárgalo primero en tu dispositivo.`,
    batch: (n) => `Procesamiento por lotes — ${n} archivos`, dl: 'descargado', processed: (ok, n) => `${ok}/${n} archivo(s) procesado(s).`,
    retrying: (n, t) => `Fallo de red — reintento ${n}/${t}…`,
    retryIn: (s) => `Conexión perdida — reintento en ${s} s…`,
    notTried: 'no intentado (red no disponible)', cancel: 'Cancelar',
    canceled: 'Envío detenido. No se ha descargado nada.',
    rename: 'Nombre del archivo descargado (opcional)',
    renameHint: 'Déjalo vacío para conservar el nombre propuesto. La extensión se añade automáticamente.',
    renameBatch: 'Varios archivos: cada resultado conserva el nombre de su archivo de origen.',
    res: {
      result: 'Resultado', copy: 'Copiar', copied: 'Copiado ✓', download: 'Descargar', open: 'Abrir enlace',
      empty: 'Sin resultado.', qrNone: 'No se detectó ningún código QR en la imagen.', exifNone: 'Sin metadatos EXIF (imagen ya limpia, o formato sin EXIF).',
      gpsWarn: 'Ubicación GPS revelada', mismatch: 'Incoherencia: la extensión declarada no coincide con el contenido real.',
      filename: 'Archivo', size: 'Tamaño', claimedExt: 'Extensión declarada', detectedType: 'Tipo real detectado', typeUnknown: 'Tipo real: no reconocido (texto sin formato o formato no binario).',
      characters: 'Caracteres', charactersNoSpaces: 'Caracteres (sin espacios)', words: 'Palabras', lines: 'Líneas', paragraphs: 'Párrafos',
      passwords: 'Contraseñas', colorsCopied: 'Colores', bytes: 'bytes',
    },
  },
  ar: {
    drag: 'اسحب ملفاتك إلى هنا', browse: 'أو انقر للتصفّح (ملف واحد أو أكثر)', process: 'معالجة',
    remove: 'إزالة', selected: (n) => `${n} ملف (ملفات) محدّد`, required: 'يرجى ملء الحقول المطلوبة.',
    netErr: 'توقّف الرفع. تحقّق من اتصالك وأعد المحاولة. لم تتم معالجة أي ملف.', errStatus: (s) => `خطأ ${s}`, uploading: 'جارٍ الرفع…',
    localProc: 'تتم المعالجة على جهازك…', doneLocal: (n, t) => `✓ تمت المعالجة على جهازك — <strong>${n}</strong> (${t}) تم التنزيل. لم يُرفع أي ملف.`,
    sending: (f, t, d, r) => `جارٍ الرفع… ${f} / ${t} · ${d}/ث${r}`, remaining: (r) => ` · يتبقّى ${r}`, remainingMin: (m, s2) => ` · يتبقّى ${m} د ${s2} ث`,
    processing: 'جارٍ المعالجة…', done: (n, s) => `✓ تمّ — تنزيل <strong>${n}</strong> (${s}).`,
    processingFor: (s) => `جارٍ المعالجة… ${s} ث`, stillWorking: ' · لا يزال الخادم يعمل، أبقِ هذه الصفحة مفتوحة.',
    emptyFile: (n) => `ملف فارغ (0 بايت) لم تتم إضافته: ${n}. إذا كان الملف محفوظًا في OneDrive أو Google Drive أو iCloud، فنزّله أولًا على جهازك.`,
    batch: (n) => `معالجة بالدُّفعات — ${n} ملفات`, dl: 'تم التنزيل', processed: (ok, n) => `تمّت معالجة ${ok}/${n} ملف (ملفات).`,
    retrying: (n, t) => `فشل في الشبكة — المحاولة ${n} من ${t}…`,
    retryIn: (s) => `انقطع الاتصال — إعادة المحاولة خلال ${s} ${s >= 3 && s <= 10 ? 'ثوانٍ' : 'ثانية'}…`,
    notTried: 'لم تتم المحاولة (الشبكة غير متاحة)', cancel: 'إلغاء',
    canceled: 'تم إيقاف الرفع. لم يتم تنزيل أي شيء.',
    rename: 'اسم الملف المُنزَّل (اختياري)',
    renameHint: 'اتركه فارغًا للإبقاء على الاسم المقترح. يُضاف الامتداد تلقائيًا.',
    renameBatch: 'ملفات متعدّدة: تحتفظ كل نتيجة باسم ملفها الأصلي.',
    res: {
      result: 'النتيجة', copy: 'نسخ', copied: '✓ تم النسخ', download: 'تنزيل', open: 'فتح الرابط',
      empty: 'لا توجد نتيجة.', qrNone: 'لم يُكتشف أي رمز QR في الصورة.', exifNone: 'لا توجد بيانات EXIF (الصورة منظّفة مسبقًا، أو صيغة بدون EXIF).',
      gpsWarn: 'تم الكشف عن الموقع الجغرافي GPS', mismatch: 'عدم تطابق: الامتداد المعلن لا يطابق المحتوى الفعلي.',
      filename: 'الملف', size: 'الحجم', claimedExt: 'الامتداد المعلن', detectedType: 'النوع الفعلي المكتشف', typeUnknown: 'النوع الفعلي: غير معروف (نص عادي أو صيغة غير ثنائية).',
      characters: 'الأحرف', charactersNoSpaces: 'الأحرف (بدون مسافات)', words: 'الكلمات', lines: 'الأسطر', paragraphs: 'الفقرات',
      passwords: 'كلمات المرور', colorsCopied: 'الألوان', bytes: 'بايت',
    },
  },
  zh: {
    drag: '将文件拖到此处', browse: '或点击浏览（一个或多个文件）', process: '处理',
    remove: '移除', selected: (n) => `已选择 ${n} 个文件`, required: '请填写必填字段。',
    netErr: '上传中断。请检查网络连接后重试。未处理任何文件。', errStatus: (s) => `错误 ${s}`, uploading: '上传中…',
    localProc: '正在您的设备上处理…', doneLocal: (n, t) => `✓ 已在您的设备上完成 — <strong>${n}</strong>（${t}）已下载。没有上传任何文件。`,
    sending: (f, t, d, r) => `上传中… ${f} / ${t} · ${d}/秒${r}`, remaining: (r) => ` · 剩余 ${r}`, remainingMin: (m, s2) => ` · 剩余 ${m} 分 ${s2} 秒`,
    processing: '处理中…', done: (n, s) => `✓ 完成——已下载 <strong>${n}</strong>（${s}）。`,
    processingFor: (s) => `处理中… ${s} 秒`, stillWorking: ' · 服务器仍在处理，请保持此页面打开。',
    emptyFile: (n) => `空文件（0 字节），未添加：${n}。如果文件存放在 OneDrive、Google Drive 或 iCloud 中，请先下载到本机。`,
    batch: (n) => `批量处理——${n} 个文件`, dl: '已下载', processed: (ok, n) => `已处理 ${ok}/${n} 个文件。`,
    retrying: (n, t) => `网络中断——正在重试 ${n}/${t}…`,
    retryIn: (s) => `连接已断开——将在 ${s} 秒后重试…`,
    notTried: '未尝试（网络不可用）', cancel: '取消',
    canceled: '上传已停止。未下载任何文件。',
    rename: '下载文件名（可选）',
    renameHint: '留空则使用建议的名称。扩展名会自动添加。',
    renameBatch: '多个文件：每个结果保留其源文件的名称。',
    res: {
      result: '结果', copy: '复制', copied: '已复制 ✓', download: '下载', open: '打开链接',
      empty: '无结果。', qrNone: '未在图像中检测到二维码。', exifNone: '无 EXIF 元数据（图像已清理，或格式不含 EXIF）。',
      gpsWarn: '已暴露 GPS 位置', mismatch: '不一致：声明的扩展名与实际内容不符。',
      filename: '文件', size: '大小', claimedExt: '声明的扩展名', detectedType: '检测到的真实类型', typeUnknown: '真实类型：无法识别（纯文本或非二进制格式）。',
      characters: '字符数', charactersNoSpaces: '字符数（不含空格）', words: '词数', lines: '行数', paragraphs: '段落数',
      passwords: '密码', colorsCopied: '颜色', bytes: '字节',
    },
  },
  tr: {
    drag: 'Dosyalarınızı buraya sürükleyin', browse: 'veya tıklayıp gözatın (bir veya birden fazla dosya)', process: 'İşle',
    remove: 'kaldır', selected: (n) => `${n} dosya seçildi`, required: 'Lütfen gerekli alanları doldurun.',
    netErr: 'Yükleme kesildi. Bağlantınızı kontrol edip tekrar deneyin: hiçbir dosya işlenmedi.', errStatus: (s) => `Hata ${s}`, uploading: 'Yükleniyor…',
    localProc: 'Cihazınızda işleniyor…', doneLocal: (n, t) => `✓ Cihazınızda tamamlandı — <strong>${n}</strong> (${t}) indirildi. Hiçbir dosya yüklenmedi.`,
    sending: (f, t, d, r) => `Yükleniyor… ${f} / ${t} · ${d}/sn${r}`, remaining: (r) => ` · ${r} kaldı`, remainingMin: (m, s2) => ` · ${m} dk ${s2} sn kaldı`,
    processing: 'İşleniyor…', done: (n, s) => `✓ Tamamlandı — <strong>${n}</strong> (${s}) indirildi.`,
    processingFor: (s) => `İşleniyor… ${s} sn`, stillWorking: ' · sunucu hâlâ çalışıyor, bu sayfayı açık tutun.',
    emptyFile: (n) => `Boş dosya (0 bayt), eklenmedi: ${n}. Dosya OneDrive, Google Drive veya iCloud'da duruyorsa önce cihazınıza indirin.`,
    batch: (n) => `Toplu işleme — ${n} dosya`, dl: 'indirildi', processed: (ok, n) => `${ok}/${n} dosya işlendi.`,
    retrying: (n, t) => `Ağ hatası — yeniden deneniyor ${n}/${t}…`,
    retryIn: (s) => `Bağlantı koptu — ${s} saniye içinde yeniden denenecek…`,
    notTried: 'denenmedi (ağ kullanılamıyor)', cancel: 'İptal',
    canceled: 'Yükleme durduruldu. Hiçbir dosya indirilmedi.',
    rename: 'İndirilen dosyanın adı (isteğe bağlı)',
    renameHint: 'Önerilen adı korumak için boş bırakın. Uzantı otomatik olarak eklenir.',
    renameBatch: 'Birden fazla dosya: her sonuç kendi kaynak dosyasının adını korur.',
    res: {
      result: 'Sonuç', copy: 'Kopyala', copied: 'Kopyalandı ✓', download: 'İndir', open: 'Bağlantıyı aç',
      empty: 'Sonuç yok.', qrNone: 'Görüntüde QR kodu algılanmadı.', exifNone: 'EXIF meta verisi yok (görüntü zaten temizlenmiş veya EXIF içermeyen biçim).',
      gpsWarn: 'GPS konumu açığa çıktı', mismatch: 'Uyumsuzluk: bildirilen uzantı gerçek içerikle eşleşmiyor.',
      filename: 'Dosya', size: 'Boyut', claimedExt: 'Bildirilen uzantı', detectedType: 'Algılanan gerçek tür', typeUnknown: 'Gerçek tür: tanınmadı (düz metin veya ikili olmayan biçim).',
      characters: 'Karakter', charactersNoSpaces: 'Karakter (boşluksuz)', words: 'Kelime', lines: 'Satır', paragraphs: 'Paragraf',
      passwords: 'Parolalar', colorsCopied: 'Renkler', bytes: 'bayt',
    },
  },
};
const W = W_STR[LANG] || W_STR.fr;
const R = W.res || W_STR.fr.res; // chaînes du panneau de résultat (outils « information »)
// Repli par clé : une traduction oubliée dans une langue afficherait « undefined » au visiteur
// au lieu de dégrader vers le français. Même intention que la ligne ci-dessus, au grain près.
const wr = (k) => W[k] || W_STR.fr[k];
const OPT_TR = {
  en: {
    'Pages à extraire': 'Pages to extract', 'Qualité / compression': 'Quality / compression', 'Standard (ebook)': 'Standard (ebook)', 'Maximale (web)': 'Maximum (web)', 'Impression': 'Print', 'Pré-presse (haute qualité)': 'Prepress (high quality)', 'Qualité': 'Quality', 'Format de sortie': 'Output format', 'Largeur (px)': 'Width (px)', 'ex. 1280': 'e.g. 1280', 'Hauteur (px)': 'Height (px)', 'ex. 720': 'e.g. 720', 'Ou échelle (%)': 'Or scale (%)', 'ex. 50': 'e.g. 50', 'Ajustement': 'Fit', 'Contenir (inside)': 'Contain (inside)', 'Remplir/recadrer (cover)': 'Fill/crop (cover)', 'Lettrebox (contain)': 'Letterbox (contain)', 'Étirer (fill)': 'Stretch (fill)', 'Couvrir (outside)': 'Cover (outside)', 'Angle': 'Angle', '90° horaire': '90° clockwise', '270° anti-horaire': '270° counter-clockwise', 'Pages (optionnel)': 'Pages (optional)', 'toutes ; ou 1-3,5': 'all; or 1-3,5', 'Marge haut (pt)': 'Top margin (pt)', 'Marge bas (pt)': 'Bottom margin (pt)', 'Marge gauche (pt)': 'Left margin (pt)', 'Marge droite (pt)': 'Right margin (pt)', 'Position': 'Position', 'Bas centre': 'Bottom center', 'Bas droite': 'Bottom right', 'Bas gauche': 'Bottom left', 'Haut centre': 'Top center', 'Haut droite': 'Top right', 'Haut gauche': 'Top left', 'Format': 'Format', '1, 2, 3…': '1, 2, 3…', 'Taille (pt)': 'Size (pt)', 'Démarrer à': 'Start at', 'Texte': 'Text', 'CONFIDENTIEL': 'CONFIDENTIAL', 'Opacité': 'Opacity', 'Taille (pt, optionnel)': 'Size (pt, optional)', 'auto': 'auto', 'Ordre des pages': 'Page order', '3,1,2 (page omise = supprimée)': '3,1,2 (omitted page = removed)', 'Résolution (DPI)': 'Resolution (DPI)', 'Qualité JPG': 'JPG quality', 'Mot de passe': 'Password', 'mot de passe': 'password', 'Mot de passe actuel': 'Current password', 'mot de passe du PDF': 'PDF password', 'Langue': 'Language', 'Anglais': 'English', 'Français': 'French', 'Anglais + Français': 'English + French', 'Allemand': 'German', 'Espagnol': 'Spanish', 'Word (.docx)': 'Word (.docx)', 'OpenDocument (.odt)': 'OpenDocument (.odt)', 'Texte brut': 'Plain text', 'URL de la page': 'Page URL', 'https://exemple.fr': 'https://example.com', 'Champs (JSON {nom: valeur})': 'Fields (JSON {name: value})', '{"nom":"Dupont","accepte":true}': '{"name":"Smith","agreed":true}', 'Aplatir (non modifiable)': 'Flatten (non-editable)', 'Non': 'No', 'Oui': 'Yes', 'Page (défaut : dernière)': 'Page (default: last)', 'ex. 1': 'e.g. 1', 'Largeur signature (pt)': 'Signature width (pt)', 'Ajouter la date': 'Add date', 'X (px)': 'X (px)', 'Y (px)': 'Y (px)', 'ex. 600': 'e.g. 600', 'ex. 400': 'e.g. 400', 'Taille (px, optionnel)': 'Size (px, optional)', 'Couleur': 'Color', 'Texte du haut': 'Top text', 'QUAND TU...': 'WHEN YOU...', 'Texte du bas': 'Bottom text', '...ÇA MARCHE': '...IT WORKS', 'Durée par image (ms)': 'Duration per frame (ms)', 'Qualité du détourage': 'Cutout quality', 'Rapide': 'Fast', 'Équilibré': 'Balanced', 'Maximale (plus lent)': 'Maximum (slower)', 'Impaires (1, 3, 5…)': 'Odd (1, 3, 5…)', 'Paires (2, 4, 6…)': 'Even (2, 4, 6…)', 'Répétitions par page': 'Repeats per page', 'Position (n° de page, vide = à la fin)': 'Position (page no., empty = at end)', 'à la fin': 'at end', 'Insérer après la page (0 = au début)': 'Insert after page (0 = at start)', 'Pages par feuille': 'Pages per sheet', '2 par feuille': '2 per sheet', '4 par feuille': '4 per sheet', '6 par feuille': '6 per sheet', '9 par feuille': '9 per sheet', 'En-tête (optionnel)': 'Header (optional)', 'Texte en haut': 'Text at top', 'Pied de page (optionnel)': 'Footer (optional)', 'Texte en bas': 'Text at bottom', 'Préfixe': 'Prefix', 'Numéro de départ': 'Starting number', 'Nombre de chiffres': 'Number of digits', 'Seuil (1-255)': 'Threshold (1-255)', 'Luminosité (1 = inchangé)': 'Brightness (1 = unchanged)', 'Contraste (1 = inchangé)': 'Contrast (1 = unchanged)', 'Saturation (1 = inchangé)': 'Saturation (1 = unchanged)', 'Teinte (°)': 'Hue (°)', 'Gamma (1-3)': 'Gamma (1-3)', 'Intensité du flou': 'Blur intensity', 'Intensité': 'Intensity', 'Taille du voisinage': 'Neighborhood size', 'Finesse (petit = gros pixels)': 'Detail (small = large pixels)', 'Sens': 'Direction', 'Horizontal': 'Horizontal', 'Vertical': 'Vertical', 'Épaisseur (px)': 'Thickness (px)', 'Couleur (ou « transparent »)': 'Color (or "transparent")', 'Rayon des coins (px)': 'Corner radius (px)', 'Couleur de fond': 'Background color', 'Canal': 'Channel', 'Rouge': 'Red', 'Vert': 'Green', 'Bleu': 'Blue', 'Alpha (transparence)': 'Alpha (transparency)', 'Couleur à remplacer': 'Color to replace', 'Tolérance (0-255)': 'Tolerance (0-255)', 'Nouvelle couleur': 'New color', 'Rendre transparent à la place': 'Make transparent instead', 'Colonnes': 'Columns', 'Taille des vignettes (px)': 'Thumbnail size (px)', 'Taille des tuiles (px)': 'Tile size (px)', 'Type de daltonisme': 'Color blindness type', 'Deutéranopie (vert)': 'Deuteranopia (green)', 'Protanopie (rouge)': 'Protanopia (red)', 'Tritanopie (bleu)': 'Tritanopia (blue)', 'Contenu (URL, texte, Wi-Fi, vCard…)': 'Content (URL, text, Wi-Fi, vCard…)', 'Couleur des modules': 'Module color', 'Taille (px)': 'Size (px)', 'Marge (modules)': 'Margin (modules)', 'Données': 'Data', 'Code 128': 'Code 128', 'Échelle': 'Scale', 'Hauteur': 'Height', 'Longueur': 'Length', 'Nombre de mots de passe': 'Number of passwords', 'Inclure des symboles': 'Include symbols', 'Zones à masquer (JSON)': 'Areas to mask (JSON)', 'Transformation': 'Transformation', 'MAJUSCULES': 'UPPERCASE', 'minuscules': 'lowercase', 'Titre (Chaque Mot)': 'Title (Each Word)', 'Phrase (Première lettre)': 'Sentence (First letter)', 'Débit (kbps)': 'Bitrate (kbps)', 'Format audio': 'Audio format', 'Texte brut': 'Plain text',
  },
  es: {
    'Pages à extraire': 'Páginas a extraer', 'Qualité / compression': 'Calidad / compresión', 'Standard (ebook)': 'Estándar (ebook)', 'Maximale (web)': 'Máxima (web)', 'Impression': 'Impresión', 'Pré-presse (haute qualité)': 'Preimpresión (alta calidad)', 'Qualité': 'Calidad', 'Format de sortie': 'Formato de salida', 'Largeur (px)': 'Anchura (px)', 'ex. 1280': 'ej. 1280', 'Hauteur (px)': 'Altura (px)', 'ex. 720': 'ej. 720', 'Ou échelle (%)': 'O escala (%)', 'ex. 50': 'ej. 50', 'Ajustement': 'Ajuste', 'Contenir (inside)': 'Contener (inside)', 'Remplir/recadrer (cover)': 'Rellenar/recortar (cover)', 'Lettrebox (contain)': 'Letterbox (contain)', 'Étirer (fill)': 'Estirar (fill)', 'Couvrir (outside)': 'Cubrir (outside)', 'Angle': 'Ángulo', '90° horaire': '90° horario', '270° anti-horaire': '270° antihorario', 'Pages (optionnel)': 'Páginas (opcional)', 'toutes ; ou 1-3,5': 'todas ; o 1-3,5', 'Marge haut (pt)': 'Margen superior (pt)', 'Marge bas (pt)': 'Margen inferior (pt)', 'Marge gauche (pt)': 'Margen izquierdo (pt)', 'Marge droite (pt)': 'Margen derecho (pt)', 'Position': 'Posición', 'Bas centre': 'Abajo centro', 'Bas droite': 'Abajo derecha', 'Bas gauche': 'Abajo izquierda', 'Haut centre': 'Arriba centro', 'Haut droite': 'Arriba derecha', 'Haut gauche': 'Arriba izquierda', 'Format': 'Formato', '1, 2, 3…': '1, 2, 3…', 'Taille (pt)': 'Tamaño (pt)', 'Démarrer à': 'Empezar en', 'Texte': 'Texto', 'CONFIDENTIEL': 'CONFIDENCIAL', 'Opacité': 'Opacidad', 'Taille (pt, optionnel)': 'Tamaño (pt, opcional)', 'auto': 'auto', 'Ordre des pages': 'Orden de las páginas', '3,1,2 (page omise = supprimée)': '3,1,2 (página omitida = eliminada)', 'Résolution (DPI)': 'Resolución (DPI)', 'Qualité JPG': 'Calidad JPG', 'Mot de passe': 'Contraseña', 'mot de passe': 'contraseña', 'Mot de passe actuel': 'Contraseña actual', 'mot de passe du PDF': 'contraseña del PDF', 'Langue': 'Idioma', 'Anglais': 'Inglés', 'Français': 'Francés', 'Anglais + Français': 'Inglés + Francés', 'Allemand': 'Alemán', 'Espagnol': 'Español', 'Word (.docx)': 'Word (.docx)', 'OpenDocument (.odt)': 'OpenDocument (.odt)', 'Texte brut': 'Texto sin formato', 'URL de la page': 'URL de la página', 'https://exemple.fr': 'https://ejemplo.es', 'Champs (JSON {nom: valeur})': 'Campos (JSON {nombre: valor})', 'Aplatir (non modifiable)': 'Aplanar (no editable)', 'Non': 'No', 'Oui': 'Sí', 'Page (défaut : dernière)': 'Página (por defecto: última)', 'ex. 1': 'ej. 1', 'Largeur signature (pt)': 'Anchura de la firma (pt)', 'Ajouter la date': 'Añadir la fecha', 'X (px)': 'X (px)', 'Y (px)': 'Y (px)', 'ex. 600': 'ej. 600', 'ex. 400': 'ej. 400', 'Taille (px, optionnel)': 'Tamaño (px, opcional)', 'Couleur': 'Color', 'Texte du haut': 'Texto superior', 'QUAND TU...': 'CUANDO...', 'Texte du bas': 'Texto inferior', '...ÇA MARCHE': '...FUNCIONA', 'Durée par image (ms)': 'Duración por imagen (ms)', 'Qualité du détourage': 'Calidad del recorte', 'Rapide': 'Rápida', 'Équilibré': 'Equilibrada', 'Maximale (plus lent)': 'Máxima (más lenta)', 'Impaires (1, 3, 5…)': 'Impares (1, 3, 5…)', 'Paires (2, 4, 6…)': 'Pares (2, 4, 6…)', 'Répétitions par page': 'Repeticiones por página', 'Position (n° de page, vide = à la fin)': 'Posición (n.º de página, vacío = al final)', 'à la fin': 'al final', 'Insérer après la page (0 = au début)': 'Insertar después de la página (0 = al principio)', 'Pages par feuille': 'Páginas por hoja', '2 par feuille': '2 por hoja', '4 par feuille': '4 por hoja', '6 par feuille': '6 por hoja', '9 par feuille': '9 por hoja', 'En-tête (optionnel)': 'Encabezado (opcional)', 'Texte en haut': 'Texto arriba', 'Pied de page (optionnel)': 'Pie de página (opcional)', 'Texte en bas': 'Texto abajo', 'Préfixe': 'Prefijo', 'Numéro de départ': 'Número inicial', 'Nombre de chiffres': 'Número de dígitos', 'Seuil (1-255)': 'Umbral (1-255)', 'Couleur (ou « transparent »)': 'Color (o «transparente»)', 'Luminosité (1 = inchangé)': 'Brillo (1 = sin cambios)', 'Contraste (1 = inchangé)': 'Contraste (1 = sin cambios)', 'Saturation (1 = inchangé)': 'Saturación (1 = sin cambios)', 'Teinte (°)': 'Tono (°)', 'Gamma (1-3)': 'Gamma (1-3)', 'Intensité du flou': 'Intensidad del desenfoque', 'Intensité': 'Intensidad', 'Taille du voisinage': 'Tamaño del vecindario', 'Finesse (petit = gros pixels)': 'Detalle (pequeño = píxeles grandes)', 'Sens': 'Sentido', 'Horizontal': 'Horizontal', 'Vertical': 'Vertical', 'Épaisseur (px)': 'Grosor (px)', 'Rayon des coins (px)': 'Radio de las esquinas (px)', 'Couleur de fond': 'Color de fondo', 'Canal': 'Canal', 'Rouge': 'Rojo', 'Vert': 'Verde', 'Bleu': 'Azul', 'Alpha (transparence)': 'Alfa (transparencia)', 'Couleur à remplacer': 'Color a reemplazar', 'Tolérance (0-255)': 'Tolerancia (0-255)', 'Nouvelle couleur': 'Nuevo color', 'Rendre transparent à la place': 'Hacer transparente en su lugar', 'Colonnes': 'Columnas', 'Taille des vignettes (px)': 'Tamaño de las miniaturas (px)', 'Taille des tuiles (px)': 'Tamaño de los mosaicos (px)', 'Type de daltonisme': 'Tipo de daltonismo', 'Deutéranopie (vert)': 'Deuteranopía (verde)', 'Protanopie (rouge)': 'Protanopía (rojo)', 'Tritanopie (bleu)': 'Tritanopía (azul)', 'Contenu (URL, texte, Wi-Fi, vCard…)': 'Contenido (URL, texto, Wi-Fi, vCard…)', 'Couleur des modules': 'Color de los módulos', 'Taille (px)': 'Tamaño (px)', 'Marge (modules)': 'Margen (módulos)', 'Données': 'Datos', 'Code 128': 'Code 128', 'Échelle': 'Escala', 'Hauteur': 'Altura', 'Longueur': 'Longitud', 'Nombre de mots de passe': 'Número de contraseñas', 'Inclure des symboles': 'Incluir símbolos', 'Zones à masquer (JSON)': 'Zonas a ocultar (JSON)', 'Transformation': 'Transformación', 'MAJUSCULES': 'MAYÚSCULAS', 'minuscules': 'minúsculas', 'Titre (Chaque Mot)': 'Título (Cada Palabra)', 'Phrase (Première lettre)': 'Frase (Primera letra)', 'Débit (kbps)': 'Tasa de bits (kbps)', 'Format audio': 'Formato de audio',
  },
  ar: {
    "Pages à extraire": "الصفحات المراد استخراجها", "Qualité / compression": "الجودة / الضغط", "Standard (ebook)": "قياسي (كتاب إلكتروني)", "Maximale (web)": "الأقصى (ويب)", "Impression": "طباعة", "Pré-presse (haute qualité)": "ما قبل الطباعة (جودة عالية)", "Qualité": "الجودة", "Format de sortie": "صيغة الإخراج", "Largeur (px)": "العرض (px)", "ex. 1280": "مثال: 1280", "Hauteur (px)": "الارتفاع (px)", "ex. 720": "مثال: 720", "Ou échelle (%)": "أو المقياس (%)", "ex. 50": "مثال: 50", "Ajustement": "الملاءمة", "Contenir (inside)": "احتواء (inside)", "Remplir/recadrer (cover)": "ملء/اقتصاص (cover)", "Lettrebox (contain)": "حواف سوداء (contain)", "Étirer (fill)": "تمديد (fill)", "Couvrir (outside)": "تغطية (outside)", "Angle": "الزاوية", "90° horaire": "90° باتجاه عقارب الساعة", "270° anti-horaire": "270° عكس عقارب الساعة", "Pages (optionnel)": "الصفحات (اختياري)", "toutes ; ou 1-3,5": "الكل ؛ أو 1-3,5", "Marge haut (pt)": "الهامش العلوي (pt)", "Marge bas (pt)": "الهامش السفلي (pt)", "Marge gauche (pt)": "الهامش الأيسر (pt)", "Marge droite (pt)": "الهامش الأيمن (pt)", "Position": "الموضع", "Bas centre": "أسفل وسط", "Bas droite": "أسفل يمين", "Bas gauche": "أسفل يسار", "Haut centre": "أعلى وسط", "Haut droite": "أعلى يمين", "Haut gauche": "أعلى يسار", "Format": "الصيغة", "1, 2, 3…": "1، 2، 3…", "Taille (pt)": "الحجم (pt)", "Démarrer à": "البدء من", "Texte": "النص", "CONFIDENTIEL": "سرّي", "Opacité": "الشفافية", "Taille (pt, optionnel)": "الحجم (pt، اختياري)", "auto": "تلقائي", "Ordre des pages": "ترتيب الصفحات", "3,1,2 (page omise = supprimée)": "3,1,2 (الصفحة المحذوفة = مُزالة)", "Résolution (DPI)": "الدقة (DPI)", "Qualité JPG": "جودة JPG", "Mot de passe": "كلمة المرور", "mot de passe": "كلمة المرور", "Mot de passe actuel": "كلمة المرور الحالية", "mot de passe du PDF": "كلمة مرور ملف PDF", "Langue": "اللغة", "Anglais": "الإنجليزية", "Français": "الفرنسية", "Anglais + Français": "الإنجليزية + الفرنسية", "Allemand": "الألمانية", "Espagnol": "الإسبانية", "Word (.docx)": "Word (.docx)", "OpenDocument (.odt)": "OpenDocument (.odt)", "Texte brut": "نص عادي", "URL de la page": "رابط الصفحة", "https://exemple.fr": "https://example.com", "Champs (JSON {nom: valeur})": "الحقول (JSON {الاسم: القيمة})", "{\"nom\":\"Dupont\",\"accepte\":true}": "{\"الاسم\":\"محمد\",\"موافق\":true}", "Aplatir (non modifiable)": "تسطيح (غير قابل للتعديل)", "Non": "لا", "Oui": "نعم", "Page (défaut : dernière)": "الصفحة (افتراضي: الأخيرة)", "ex. 1": "مثال: 1", "Largeur signature (pt)": "عرض التوقيع (pt)", "Ajouter la date": "إضافة التاريخ", "X (px)": "X (px)", "Y (px)": "Y (px)", "ex. 600": "مثال: 600", "ex. 400": "مثال: 400", "Taille (px, optionnel)": "الحجم (px، اختياري)", "Couleur": "اللون", "Texte du haut": "النص العلوي", "QUAND TU...": "عندما...", "Texte du bas": "النص السفلي", "...ÇA MARCHE": "...ينجح", "Durée par image (ms)": "المدة لكل إطار (ms)", "Qualité du détourage": "جودة القص", "Rapide": "سريع", "Équilibré": "متوازن", "Maximale (plus lent)": "الأقصى (أبطأ)", "Impaires (1, 3, 5…)": "الفردية (1، 3، 5…)", "Paires (2, 4, 6…)": "الزوجية (2، 4، 6…)", "Répétitions par page": "التكرارات لكل صفحة", "Position (n° de page, vide = à la fin)": "الموضع (رقم الصفحة، فارغ = في النهاية)", "à la fin": "في النهاية", "Insérer après la page (0 = au début)": "الإدراج بعد الصفحة (0 = في البداية)", "Pages par feuille": "الصفحات لكل ورقة", "2 par feuille": "2 لكل ورقة", "4 par feuille": "4 لكل ورقة", "6 par feuille": "6 لكل ورقة", "9 par feuille": "9 لكل ورقة", "En-tête (optionnel)": "الترويسة (اختياري)", "Texte en haut": "النص في الأعلى", "Pied de page (optionnel)": "تذييل الصفحة (اختياري)", "Texte en bas": "النص في الأسفل", "Préfixe": "البادئة", "Numéro de départ": "رقم البداية", "Nombre de chiffres": "عدد الأرقام", "Seuil (1-255)": "العتبة (1-255)", "Luminosité (1 = inchangé)": "السطوع (1 = دون تغيير)", "Contraste (1 = inchangé)": "التباين (1 = دون تغيير)", "Saturation (1 = inchangé)": "التشبّع (1 = دون تغيير)", "Teinte (°)": "تدرّج اللون (°)", "Gamma (1-3)": "Gamma (1-3)", "Intensité du flou": "شدة التمويه", "Intensité": "الشدة", "Taille du voisinage": "حجم الجوار", "Finesse (petit = gros pixels)": "الدقة (صغير = بكسلات كبيرة)", "Sens": "الاتجاه", "Horizontal": "أفقي", "Vertical": "عمودي", "Épaisseur (px)": "السماكة (px)", "Couleur (ou « transparent »)": "اللون (أو «شفاف»)", "Rayon des coins (px)": "نصف قطر الزوايا (px)", "Couleur de fond": "لون الخلفية", "Canal": "القناة", "Rouge": "أحمر", "Vert": "أخضر", "Bleu": "أزرق", "Alpha (transparence)": "Alpha (الشفافية)", "Couleur à remplacer": "اللون المراد استبداله", "Tolérance (0-255)": "التسامح (0-255)", "Nouvelle couleur": "اللون الجديد", "Rendre transparent à la place": "جعله شفافًا بدلًا من ذلك", "Colonnes": "الأعمدة", "Taille des vignettes (px)": "حجم المصغّرات (px)", "Taille des tuiles (px)": "حجم المربعات (px)", "Type de daltonisme": "نوع عمى الألوان", "Deutéranopie (vert)": "عمى الأخضر (Deuteranopia)", "Protanopie (rouge)": "عمى الأحمر (Protanopia)", "Tritanopie (bleu)": "عمى الأزرق (Tritanopia)", "Contenu (URL, texte, Wi-Fi, vCard…)": "المحتوى (URL، نص، Wi-Fi، vCard…)", "Couleur des modules": "لون الوحدات", "Taille (px)": "الحجم (px)", "Marge (modules)": "الهامش (وحدات)", "Données": "البيانات", "Code 128": "Code 128", "Échelle": "المقياس", "Hauteur": "الارتفاع", "Longueur": "الطول", "Nombre de mots de passe": "عدد كلمات المرور", "Inclure des symboles": "تضمين الرموز", "Zones à masquer (JSON)": "المناطق المراد إخفاؤها (JSON)", "Transformation": "التحويل", "MAJUSCULES": "أحرف كبيرة", "minuscules": "أحرف صغيرة", "Titre (Chaque Mot)": "عنوان (كل كلمة)", "Phrase (Première lettre)": "جملة (الحرف الأول)", "Débit (kbps)": "معدل البت (kbps)", "Format audio": "صيغة الصوت",
  },
  zh: {
    "Pages à extraire": "要提取的页面", "Qualité / compression": "质量 / 压缩", "Standard (ebook)": "标准（电子书）", "Maximale (web)": "最高（网页）", "Impression": "打印", "Pré-presse (haute qualité)": "印前（高质量）", "Qualité": "质量", "Format de sortie": "输出格式", "Largeur (px)": "宽度 (px)", "ex. 1280": "例如 1280", "Hauteur (px)": "高度 (px)", "ex. 720": "例如 720", "Ou échelle (%)": "或缩放 (%)", "ex. 50": "例如 50", "Ajustement": "适配", "Contenir (inside)": "包含 (inside)", "Remplir/recadrer (cover)": "填充/裁剪 (cover)", "Lettrebox (contain)": "加黑边 (contain)", "Étirer (fill)": "拉伸 (fill)", "Couvrir (outside)": "覆盖 (outside)", "Angle": "角度", "90° horaire": "90° 顺时针", "270° anti-horaire": "270° 逆时针", "Pages (optionnel)": "页面（可选）", "toutes ; ou 1-3,5": "全部 ; 或 1-3,5", "Marge haut (pt)": "上边距 (pt)", "Marge bas (pt)": "下边距 (pt)", "Marge gauche (pt)": "左边距 (pt)", "Marge droite (pt)": "右边距 (pt)", "Position": "位置", "Bas centre": "底部居中", "Bas droite": "底部右侧", "Bas gauche": "底部左侧", "Haut centre": "顶部居中", "Haut droite": "顶部右侧", "Haut gauche": "顶部左侧", "Format": "格式", "1, 2, 3…": "1、2、3…", "Taille (pt)": "大小 (pt)", "Démarrer à": "起始于", "Texte": "文本", "CONFIDENTIEL": "机密", "Opacité": "不透明度", "Taille (pt, optionnel)": "大小 (pt，可选)", "auto": "自动", "Ordre des pages": "页面顺序", "3,1,2 (page omise = supprimée)": "3,1,2（省略的页面 = 删除）", "Résolution (DPI)": "分辨率 (DPI)", "Qualité JPG": "JPG 质量", "Mot de passe": "密码", "mot de passe": "密码", "Mot de passe actuel": "当前密码", "mot de passe du PDF": "PDF 密码", "Langue": "语言", "Anglais": "英语", "Français": "法语", "Anglais + Français": "英语 + 法语", "Allemand": "德语", "Espagnol": "西班牙语", "Word (.docx)": "Word (.docx)", "OpenDocument (.odt)": "OpenDocument (.odt)", "Texte brut": "纯文本", "URL de la page": "页面网址", "https://exemple.fr": "https://example.com", "Champs (JSON {nom: valeur})": "字段 (JSON {名称: 值})", "{\"nom\":\"Dupont\",\"accepte\":true}": "{\"姓名\":\"张三\",\"同意\":true}", "Aplatir (non modifiable)": "展平（不可编辑）", "Non": "否", "Oui": "是", "Page (défaut : dernière)": "页面（默认：最后一页）", "ex. 1": "例如 1", "Largeur signature (pt)": "签名宽度 (pt)", "Ajouter la date": "添加日期", "X (px)": "X (px)", "Y (px)": "Y (px)", "ex. 600": "例如 600", "ex. 400": "例如 400", "Taille (px, optionnel)": "大小 (px，可选)", "Couleur": "颜色", "Texte du haut": "顶部文本", "QUAND TU...": "当你...", "Texte du bas": "底部文本", "...ÇA MARCHE": "...成功了", "Durée par image (ms)": "每帧时长 (ms)", "Qualité du détourage": "抠图质量", "Rapide": "快速", "Équilibré": "平衡", "Maximale (plus lent)": "最高（较慢）", "Impaires (1, 3, 5…)": "奇数 (1、3、5…)", "Paires (2, 4, 6…)": "偶数 (2、4、6…)", "Répétitions par page": "每页重复次数", "Position (n° de page, vide = à la fin)": "位置（页码，留空 = 末尾）", "à la fin": "末尾", "Insérer après la page (0 = au début)": "插入到页面之后（0 = 开头）", "Pages par feuille": "每张纸的页数", "2 par feuille": "每张 2 页", "4 par feuille": "每张 4 页", "6 par feuille": "每张 6 页", "9 par feuille": "每张 9 页", "En-tête (optionnel)": "页眉（可选）", "Texte en haut": "顶部文本", "Pied de page (optionnel)": "页脚（可选）", "Texte en bas": "底部文本", "Préfixe": "前缀", "Numéro de départ": "起始编号", "Nombre de chiffres": "位数", "Seuil (1-255)": "阈值 (1-255)", "Luminosité (1 = inchangé)": "亮度（1 = 不变）", "Contraste (1 = inchangé)": "对比度（1 = 不变）", "Saturation (1 = inchangé)": "饱和度（1 = 不变）", "Teinte (°)": "色调 (°)", "Gamma (1-3)": "Gamma (1-3)", "Intensité du flou": "模糊强度", "Intensité": "强度", "Taille du voisinage": "邻域大小", "Finesse (petit = gros pixels)": "精细度（越小 = 像素越大）", "Sens": "方向", "Horizontal": "水平", "Vertical": "垂直", "Épaisseur (px)": "粗细 (px)", "Couleur (ou « transparent »)": "颜色（或 «透明»）", "Rayon des coins (px)": "圆角半径 (px)", "Couleur de fond": "背景颜色", "Canal": "通道", "Rouge": "红色", "Vert": "绿色", "Bleu": "蓝色", "Alpha (transparence)": "Alpha（透明度）", "Couleur à remplacer": "要替换的颜色", "Tolérance (0-255)": "容差 (0-255)", "Nouvelle couleur": "新颜色", "Rendre transparent à la place": "改为设为透明", "Colonnes": "列数", "Taille des vignettes (px)": "缩略图大小 (px)", "Taille des tuiles (px)": "平铺大小 (px)", "Type de daltonisme": "色盲类型", "Deutéranopie (vert)": "绿色盲 (Deuteranopia)", "Protanopie (rouge)": "红色盲 (Protanopia)", "Tritanopie (bleu)": "蓝色盲 (Tritanopia)", "Contenu (URL, texte, Wi-Fi, vCard…)": "内容 (URL、文本、Wi-Fi、vCard…)", "Couleur des modules": "模块颜色", "Taille (px)": "大小 (px)", "Marge (modules)": "边距（模块）", "Données": "数据", "Code 128": "Code 128", "Échelle": "缩放", "Hauteur": "高度", "Longueur": "长度", "Nombre de mots de passe": "密码数量", "Inclure des symboles": "包含符号", "Zones à masquer (JSON)": "要遮盖的区域 (JSON)", "Transformation": "转换", "MAJUSCULES": "大写", "minuscules": "小写", "Titre (Chaque Mot)": "标题（每个单词）", "Phrase (Première lettre)": "句子（首字母）", "Débit (kbps)": "比特率 (kbps)", "Format audio": "音频格式",
  },
  tr: {
    "Pages à extraire": "Çıkarılacak sayfalar", "Qualité / compression": "Kalite / sıkıştırma", "Standard (ebook)": "Standart (ebook)", "Maximale (web)": "En yüksek (web)", "Impression": "Baskı", "Pré-presse (haute qualité)": "Baskı öncesi (yüksek kalite)", "Qualité": "Kalite", "Format de sortie": "Çıktı biçimi", "Largeur (px)": "Genişlik (px)", "ex. 1280": "örn. 1280", "Hauteur (px)": "Yükseklik (px)", "ex. 720": "örn. 720", "Ou échelle (%)": "Veya ölçek (%)", "ex. 50": "örn. 50", "Ajustement": "Sığdırma", "Contenir (inside)": "Sığdır (inside)", "Remplir/recadrer (cover)": "Doldur/kırp (cover)", "Lettrebox (contain)": "Letterbox (contain)", "Étirer (fill)": "Uzat (fill)", "Couvrir (outside)": "Kapla (outside)", "Angle": "Açı", "90° horaire": "90° saat yönünde", "270° anti-horaire": "270° saat yönünün tersine", "Pages (optionnel)": "Sayfalar (isteğe bağlı)", "toutes ; ou 1-3,5": "tümü ; veya 1-3,5", "Marge haut (pt)": "Üst kenar boşluğu (pt)", "Marge bas (pt)": "Alt kenar boşluğu (pt)", "Marge gauche (pt)": "Sol kenar boşluğu (pt)", "Marge droite (pt)": "Sağ kenar boşluğu (pt)", "Position": "Konum", "Bas centre": "Alt orta", "Bas droite": "Alt sağ", "Bas gauche": "Alt sol", "Haut centre": "Üst orta", "Haut droite": "Üst sağ", "Haut gauche": "Üst sol", "Format": "Biçim", "1, 2, 3…": "1, 2, 3…", "Taille (pt)": "Boyut (pt)", "Démarrer à": "Başlangıç", "Texte": "Metin", "CONFIDENTIEL": "GİZLİ", "Opacité": "Saydamlık", "Taille (pt, optionnel)": "Boyut (pt, isteğe bağlı)", "auto": "otomatik", "Ordre des pages": "Sayfa sırası", "3,1,2 (page omise = supprimée)": "3,1,2 (atlanan sayfa = silinir)", "Résolution (DPI)": "Çözünürlük (DPI)", "Qualité JPG": "JPG kalitesi", "Mot de passe": "Parola", "mot de passe": "parola", "Mot de passe actuel": "Mevcut parola", "mot de passe du PDF": "PDF parolası", "Langue": "Dil", "Anglais": "İngilizce", "Français": "Fransızca", "Anglais + Français": "İngilizce + Fransızca", "Allemand": "Almanca", "Espagnol": "İspanyolca", "Word (.docx)": "Word (.docx)", "OpenDocument (.odt)": "OpenDocument (.odt)", "Texte brut": "Düz metin", "URL de la page": "Sayfa URL'si", "https://exemple.fr": "https://example.com", "Champs (JSON {nom: valeur})": "Alanlar (JSON {ad: değer})", "{\"nom\":\"Dupont\",\"accepte\":true}": "{\"ad\":\"Yılmaz\",\"kabul\":true}", "Aplatir (non modifiable)": "Düzleştir (değiştirilemez)", "Non": "Hayır", "Oui": "Evet", "Page (défaut : dernière)": "Sayfa (varsayılan: sonuncu)", "ex. 1": "örn. 1", "Largeur signature (pt)": "İmza genişliği (pt)", "Ajouter la date": "Tarih ekle", "X (px)": "X (px)", "Y (px)": "Y (px)", "ex. 600": "örn. 600", "ex. 400": "örn. 400", "Taille (px, optionnel)": "Boyut (px, isteğe bağlı)", "Couleur": "Renk", "Texte du haut": "Üst metin", "QUAND TU...": "SEN...", "Texte du bas": "Alt metin", "...ÇA MARCHE": "...İŞE YARIYOR", "Durée par image (ms)": "Kare başına süre (ms)", "Qualité du détourage": "Kesim kalitesi", "Rapide": "Hızlı", "Équilibré": "Dengeli", "Maximale (plus lent)": "En yüksek (daha yavaş)", "Impaires (1, 3, 5…)": "Tek (1, 3, 5…)", "Paires (2, 4, 6…)": "Çift (2, 4, 6…)", "Répétitions par page": "Sayfa başına tekrar", "Position (n° de page, vide = à la fin)": "Konum (sayfa no., boş = sonda)", "à la fin": "sonda", "Insérer après la page (0 = au début)": "Sayfadan sonra ekle (0 = başta)", "Pages par feuille": "Yaprak başına sayfa", "2 par feuille": "Yaprak başına 2", "4 par feuille": "Yaprak başına 4", "6 par feuille": "Yaprak başına 6", "9 par feuille": "Yaprak başına 9", "En-tête (optionnel)": "Üst bilgi (isteğe bağlı)", "Texte en haut": "Üstteki metin", "Pied de page (optionnel)": "Alt bilgi (isteğe bağlı)", "Texte en bas": "Alttaki metin", "Préfixe": "Ön ek", "Numéro de départ": "Başlangıç numarası", "Nombre de chiffres": "Basamak sayısı", "Seuil (1-255)": "Eşik (1-255)", "Luminosité (1 = inchangé)": "Parlaklık (1 = değişmez)", "Contraste (1 = inchangé)": "Kontrast (1 = değişmez)", "Saturation (1 = inchangé)": "Doygunluk (1 = değişmez)", "Teinte (°)": "Ton (°)", "Gamma (1-3)": "Gamma (1-3)", "Intensité du flou": "Bulanıklık şiddeti", "Intensité": "Şiddet", "Taille du voisinage": "Komşuluk boyutu", "Finesse (petit = gros pixels)": "İncelik (küçük = büyük pikseller)", "Sens": "Yön", "Horizontal": "Yatay", "Vertical": "Dikey", "Épaisseur (px)": "Kalınlık (px)", "Couleur (ou « transparent »)": "Renk (veya « saydam »)", "Rayon des coins (px)": "Köşe yarıçapı (px)", "Couleur de fond": "Arka plan rengi", "Canal": "Kanal", "Rouge": "Kırmızı", "Vert": "Yeşil", "Bleu": "Mavi", "Alpha (transparence)": "Alpha (saydamlık)", "Couleur à remplacer": "Değiştirilecek renk", "Tolérance (0-255)": "Tolerans (0-255)", "Nouvelle couleur": "Yeni renk", "Rendre transparent à la place": "Bunun yerine saydam yap", "Colonnes": "Sütunlar", "Taille des vignettes (px)": "Küçük resim boyutu (px)", "Taille des tuiles (px)": "Döşeme boyutu (px)", "Type de daltonisme": "Renk körlüğü türü", "Deutéranopie (vert)": "Deuteranopi (yeşil)", "Protanopie (rouge)": "Protanopi (kırmızı)", "Tritanopie (bleu)": "Tritanopi (mavi)", "Contenu (URL, texte, Wi-Fi, vCard…)": "İçerik (URL, metin, Wi-Fi, vCard…)", "Couleur des modules": "Modül rengi", "Taille (px)": "Boyut (px)", "Marge (modules)": "Kenar boşluğu (modül)", "Données": "Veri", "Code 128": "Code 128", "Échelle": "Ölçek", "Hauteur": "Yükseklik", "Longueur": "Uzunluk", "Nombre de mots de passe": "Parola sayısı", "Inclure des symboles": "Sembolleri dahil et", "Zones à masquer (JSON)": "Maskelenecek alanlar (JSON)", "Transformation": "Dönüşüm", "MAJUSCULES": "BÜYÜK HARF", "minuscules": "küçük harf", "Titre (Chaque Mot)": "Başlık (Her Kelime)", "Phrase (Première lettre)": "Cümle (İlk harf)", "Débit (kbps)": "Bit hızı (kbps)", "Format audio": "Ses biçimi",
  },
};
const tr = (s) => (LANG !== 'fr' && OPT_TR[LANG] && OPT_TR[LANG][s]) || s;

// ---------- Utilitaires ----------
/**
 * Temps restant, formulé. Rend une chaîne VIDE tant que l'estimation n'est pas crédible :
 * annoncer « 2 s » puis « 4 min » trois secondes plus tard use la confiance plus vite qu'un
 * silence. On attend donc d'avoir une fenêtre de mesure, et on n'affiche pas au-delà de
 * deux heures, où le chiffre ne veut plus rien dire.
 */
function resteEnMots(secondes) {
  if (!(secondes > 0) || secondes > 7200) return '';
  // On arrondit le TOTAL avant de le decouper : arrondir les secondes separement donne
  // « 4 min 60 s » des que le reste depasse 59,5.
  const total = Math.round(secondes);
  if (total < 60) return W.remaining(`${Math.max(1, total)} s`);
  return W.remainingMin(Math.floor(total / 60), total % 60);
}

function fmtBytes(n) {
  const u = LANG === 'fr' ? ['o', 'Ko', 'Mo'] : ['B', 'KB', 'MB'];
  if (n < 1024) return `${n} ${u[0]}`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} ${u[1]}`;
  return `${(n / 1048576).toFixed(2)} ${u[2]}`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function filenameFrom(cd) {
  if (!cd) return null;
  let m = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (m) { try { return decodeURIComponent(m[1]); } catch { return m[1]; } }
  m = cd.match(/filename="?([^";]+)"?/i);
  return m ? m[1] : null;
}
function triggerDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function downloadText(text, name, mime) {
  triggerDownload(new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), name);
}

// ---------- Panneau de résultat (outils « information ») ----------
const isHttpUrl = (s) => /^https?:\/\/\S+$/i.test(String(s).trim());
const isWifi = (s) => /^WIFI:/i.test(String(s).trim());
function parseWifi(s) {
  // WIFI:T:WPA;S:MonRéseau;P:secret;H:false;;
  const out = {};
  String(s).replace(/^WIFI:/i, '').split(';').forEach((kv) => {
    const m = kv.match(/^([TSPH]):(.*)$/i);
    if (m) out[m[1].toUpperCase()] = m[2];
  });
  return { ssid: out.S || '', password: out.P || '', security: out.T || '', hidden: /^true$/i.test(out.H || '') };
}

// Repli de copie via une zone de texte temporaire + execCommand (navigateurs anciens
// ou contextes où l'API Clipboard échoue, ex. navigateur sans focus/permission).
function copyTextFallback(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.focus(); ta.select();
    const okExec = document.execCommand('copy');
    ta.remove();
    return okExec;
  } catch { return false; }
}
// Copie un texte dans le presse-papier ; renvoie une promesse résolue si une voie a réussi.
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => {
      // L'API a échoué (focus/permission) → on tente le repli synchrone.
      if (copyTextFallback(text)) return;
      throw new Error('copy-failed');
    });
  }
  return copyTextFallback(text) ? Promise.resolve() : Promise.reject(new Error('copy-failed'));
}
// Câble un bouton « Copier » : copie `getText()` puis affiche « Copié ✓ » brièvement.
// Le retour visuel s'affiche même si la copie échoue (l'utilisateur peut sélectionner
// le texte manuellement) — l'essentiel est l'affichage in-page du résultat.
function wireCopyButton(btn, getText) {
  if (!btn) return;
  const flash = () => {
    const prev = btn.dataset.label || btn.textContent;
    btn.dataset.label = prev;
    btn.textContent = R.copied;
    btn.classList.add('is-copied');
    setTimeout(() => { btn.textContent = prev; btn.classList.remove('is-copied'); }, 1600);
  };
  btn.addEventListener('click', () => {
    Promise.resolve().then(() => copyText(getText())).then(flash).catch(flash);
  });
}

const kvRow = (label, value) =>
  `<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line/60 py-1.5 last:border-0">
    <span class="text-sm font-semibold text-ink-soft">${escapeHtml(label)}</span>
    <span class="font-mono text-sm text-ink break-all">${escapeHtml(value)}</span>
  </div>`;
const monoBlock = (text) =>
  `<pre class="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-none border-[1.5px] border-line-ink bg-paper p-3 font-mono text-sm text-ink">${escapeHtml(text)}</pre>`;

// Construit le HTML interne du panneau + renvoie { html, copyText, download } pour chaque outil.
function buildResultBody(tool, data) {
  const id = tool.id;

  if (id === 'qr-read') {
    const content = data && data.content;
    if (!content) return { html: `<p class="text-ink-soft">${escapeHtml(R.qrNone)}</p>`, copyText: null };
    let extra = '';
    if (isWifi(content)) {
      const w = parseWifi(content);
      extra = `<div class="mt-3 grid gap-1">
        ${w.ssid ? kvRow('Wi-Fi (SSID)', w.ssid) : ''}
        ${w.password ? kvRow(R.passwords, w.password) : ''}
        ${w.security ? kvRow('Type', w.security) : ''}
      </div>`;
    } else if (isHttpUrl(content)) {
      extra = `<div class="mt-3"><a href="${escapeHtml(content.trim())}" target="_blank" rel="noopener nofollow" class="inline-flex items-center gap-1 font-display font-bold text-vermillon underline">${escapeHtml(R.open)} ↗</a></div>`;
    }
    return {
      html: `<div class="font-display text-lg font-bold text-ink break-words">${escapeHtml(content)}</div>${extra}`,
      copyText: content,
      download: { text: content + '\n', name: 'qr-decode.txt' },
    };
  }

  if (id === 'priv-hash') {
    const rows = [
      kvRow(R.filename, data.filename),
      kvRow(R.size, `${data.size} ${R.bytes}`),
      kvRow('MD5', data.md5), kvRow('SHA-1', data.sha1), kvRow('SHA-256', data.sha256),
    ].join('');
    const txt = `MD5     : ${data.md5}\nSHA-1   : ${data.sha1}\nSHA-256 : ${data.sha256}\n`;
    return { html: `<div class="grid">${rows}</div>`, copyText: txt, download: { text: `${R.filename} : ${data.filename}\n${R.size} : ${data.size} ${R.bytes}\n\n${txt}`, name: 'empreintes.txt' } };
  }

  if (id === 'priv-filetype') {
    const rows = [
      kvRow(R.filename, data.filename),
      kvRow(R.claimedExt, data.claimedExt ? `.${data.claimedExt}` : '—'),
      kvRow(R.detectedType, data.detectedMime ? `${data.detectedMime} (.${data.detectedExt})` : R.typeUnknown),
    ].join('');
    const warn = data.mismatch ? `<div class="mt-3 border-[1.5px] border-vermillon bg-vermillon/5 p-2 text-sm font-semibold text-vermillon">⚠ ${escapeHtml(R.mismatch)}</div>` : '';
    return { html: `<div class="grid">${rows}</div>${warn}`, copyText: JSON.stringify(data, null, 2), download: { text: JSON.stringify(data, null, 2), name: 'type-fichier.json', mime: 'application/json' } };
  }

  if (id === 'priv-exif') {
    if (!data.hasExif) return { html: `<p class="text-ink-soft">${escapeHtml(R.exifNone)}</p>`, copyText: null };
    const rows = (data.fields || []).map((f) => kvRow(f.label, f.value)).join('');
    let gps = '';
    let copyLines = (data.fields || []).map((f) => `${f.label} : ${f.value}`);
    if (data.gps) {
      gps = `<div class="mt-3 border-[1.5px] border-vermillon bg-vermillon/5 p-3 text-sm">
        <p class="font-semibold text-vermillon">⚠ ${escapeHtml(R.gpsWarn)} : ${data.gps.lat}, ${data.gps.lon}</p>
        <a href="${escapeHtml(data.gps.mapUrl)}" target="_blank" rel="noopener nofollow" class="mt-1 inline-block font-display font-bold text-vermillon underline">OpenStreetMap ↗</a>
      </div>`;
      copyLines.push(`GPS : ${data.gps.lat}, ${data.gps.lon}`, data.gps.mapUrl);
    }
    const txt = copyLines.join('\n') + '\n';
    return { html: `<div class="grid">${rows}</div>${gps}`, copyText: txt, download: { text: txt, name: 'exif.txt' } };
  }

  if (id === 'doc-count') {
    const order = [['characters', R.characters], ['charactersNoSpaces', R.charactersNoSpaces], ['words', R.words], ['lines', R.lines], ['paragraphs', R.paragraphs]];
    const rows = order.map(([k, label]) => kvRow(label, String(data[k] ?? 0))).join('');
    const txt = order.map(([k, label]) => `${label} : ${data[k] ?? 0}`).join('\n') + '\n';
    return { html: `<div class="grid">${rows}</div>`, copyText: txt, download: { text: txt, name: 'statistiques.txt' } };
  }

  if (id === 'priv-password') {
    const list = (data.passwords || []);
    if (!list.length) return { html: `<p class="text-ink-soft">${escapeHtml(R.empty)}</p>`, copyText: null };
    const items = list.map((p) => `<li class="font-mono text-sm text-ink break-all border-b border-line/60 py-1.5 last:border-0">${escapeHtml(p)}</li>`).join('');
    return { html: `<ul class="grid">${items}</ul>`, copyText: list.join('\n'), download: { text: list.join('\n') + '\n', name: 'mots-de-passe.txt' } };
  }

  if (id === 'img-base64') {
    const uri = data.dataUri || '';
    const preview = uri ? `<img src="${escapeHtml(uri)}" alt="" class="mb-3 max-h-40 border-[1.5px] border-line-ink bg-checker" />` : '';
    return { html: `${preview}${monoBlock(uri)}`, copyText: uri, download: { text: uri + '\n', name: 'base64.txt' } };
  }

  if (id === 'img-palette') {
    const colors = (data.colors || []);
    if (!colors.length) return { html: `<p class="text-ink-soft">${escapeHtml(R.empty)}</p>`, copyText: null };
    const swatches = colors.map((c) => `
      <div class="flex flex-col items-center gap-1">
        <span class="block h-14 w-14 border-[1.5px] border-line-ink" style="background:${escapeHtml(c.hex)}"></span>
        <span class="font-mono text-xs text-ink">${escapeHtml(c.hex)}</span>
      </div>`).join('');
    const hexes = colors.map((c) => c.hex).join('\n');
    return { html: `<div class="flex flex-wrap gap-3">${swatches}</div>`, copyText: hexes, download: { text: hexes + '\n', name: 'palette.txt' } };
  }

  if (id === 'img-histogram') {
    const uri = data.dataUri || '';
    if (!uri) return { html: `<p class="text-ink-soft">${escapeHtml(R.empty)}</p>`, copyText: null };
    return {
      html: `<img src="${escapeHtml(uri)}" alt="${escapeHtml(R.result)}" class="w-full border-[1.5px] border-line-ink" />`,
      copyText: null,
      download: { blob: dataUriToBlob(uri), name: 'histogramme.png' },
    };
  }

  // Repli générique : objet → table clé/valeur, sinon JSON brut.
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const rows = Object.entries(data).map(([k, v]) => kvRow(k, typeof v === 'object' ? JSON.stringify(v) : String(v))).join('');
    const txt = JSON.stringify(data, null, 2);
    return { html: rows ? `<div class="grid">${rows}</div>` : `<p class="text-ink-soft">${escapeHtml(R.empty)}</p>`, copyText: txt, download: { text: txt, name: 'resultat.json', mime: 'application/json' } };
  }
  const txt = JSON.stringify(data, null, 2);
  return { html: monoBlock(txt), copyText: txt, download: { text: txt, name: 'resultat.json', mime: 'application/json' } };
}

function dataUriToBlob(uri) {
  const [head, b64] = String(uri).split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64 || '');
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function renderResultPanel(resEl, tool, data) {
  let body;
  try { body = buildResultBody(tool, data); }
  catch { body = { html: `<p class="text-ink-soft">${escapeHtml(R.empty)}</p>`, copyText: null }; }

  const btnCls = 'btn-stamp rounded-none px-3 py-1.5 text-sm font-display font-bold';
  const showCopy = body.copyText != null;
  const showDl = !!body.download;
  resEl.className = 'mt-4 border-[1.5px] border-bleu bg-bleu/5 p-4 text-sm text-bleu-ink';
  resEl.innerHTML = `
    <div class="mb-3 flex items-center justify-between gap-3">
      <span class="font-display text-base font-bold text-ink">${escapeHtml(R.result)}</span>
      <div class="flex shrink-0 gap-2">
        ${showCopy ? `<button data-res-copy class="${btnCls}">${escapeHtml(R.copy)}</button>` : ''}
        ${showDl ? `<button data-res-dl class="${btnCls}">${escapeHtml(R.download)}</button>` : ''}
      </div>
    </div>
    <div data-res-body>${body.html}</div>`;
  resEl.classList.remove('hidden');

  if (showCopy) wireCopyButton(resEl.querySelector('[data-res-copy]'), () => body.copyText);
  if (showDl) {
    const dlBtn = resEl.querySelector('[data-res-dl]');
    dlBtn.addEventListener('click', () => {
      const d = body.download;
      if (d.blob) triggerDownload(d.blob, d.name);
      else downloadText(d.text, d.name, d.mime);
    });
  }
}

// ---------- Rendu du widget ----------
/**
 * Champ de renommage du fichier reçu.
 *
 * VOLONTAIREMENT hors de `tool.options` : `collectOptions` envoie au serveur tout ce qui porte
 * un [data-opt], or ce nom doit rester dans le navigateur. L'attribut [data-outname] lui est
 * invisible. On utilise un placeholder et non une valeur : champ vide = comportement d'origine
 * strictement identique, rien à effacer pour le visiteur, et l'aperçu peut se rafraîchir sans
 * écraser une saisie en cours.
 */
function renameMarkup() {
  const cls = 'w-full rounded-none border-[1.5px] border-line-ink bg-paper px-3 py-2 text-ink'
    + ' placeholder:text-ink-faint focus:border-vermillon focus:outline-none'
    + ' disabled:opacity-40 disabled:cursor-not-allowed';
  // dir="ltr" même en arabe : une extension latine rendue en RTL se lirait « fdp. » et
  // donnerait au visiteur une fausse idée du type de fichier qu'il reçoit.
  return `<div class="mt-6">
      <label for="outname" class="block text-sm font-semibold text-ink-soft mb-1">${escapeHtml(wr('rename'))}</label>
      <input id="outname" data-outname type="text" dir="ltr" autocomplete="off" spellcheck="false" maxlength="160" aria-describedby="outname-hint" class="${cls}" />
      <p id="outname-hint" data-outname-hint aria-live="polite" class="mt-1 text-xs text-ink-faint">${escapeHtml(wr('renameHint'))}</p>
    </div>`;
}

function optMarkup(o) {
  const inputCls = 'w-full rounded-none border-[1.5px] border-line-ink bg-paper px-3 py-2 text-ink placeholder:text-ink-faint focus:border-vermillon focus:outline-none';
  const label = `<label class="block text-sm font-semibold text-ink-soft mb-1">${tr(o.label)}</label>`;
  if (o.type === 'select') {
    return `<div>${label}<select data-opt="${o.name}" class="${inputCls}">
      ${o.choices.map(([v, l]) => `<option value="${v}" ${o.default === v ? 'selected' : ''}>${tr(l)}</option>`).join('')}
    </select></div>`;
  }
  if (o.type === 'range') {
    return `<div class="sm:col-span-2"><label class="block text-sm font-semibold text-ink-soft mb-1">${tr(o.label)} : <span data-rangeval="${o.name}" class="text-vermillon font-bold">${o.default}</span></label>
      <input data-opt="${o.name}" type="range" min="${o.min}" max="${o.max}" step="${o.step ?? 1}" value="${o.default}" class="w-full accent-vermillon" /></div>`;
  }
  if (o.type === 'textarea') {
    return `<div class="sm:col-span-2">${label}<textarea data-opt="${o.name}" rows="3" autocomplete="off" placeholder="${tr(o.placeholder || '')}" ${o.required ? 'data-required="1"' : ''} class="${inputCls} font-mono text-sm"></textarea></div>`;
  }
  const inputType = o.type === 'number' ? 'number' : o.type === 'password' ? 'password' : 'text';
  // « new-password » sur les champs mot de passe (PDF protéger/déverrouiller) : ce ne sont PAS des identifiants de
  // connexion : le navigateur ne doit ni les enregistrer, ni les croire réutilisés. « off » ailleurs (aucun remplissage auto d'identifiant dans un champ d'outil).
  const autoAttr = o.type === 'password' ? ' autocomplete="new-password"' : ' autocomplete="off"';
  return `<div>${label}<input data-opt="${o.name}" type="${inputType}"${autoAttr} placeholder="${tr(o.placeholder || '')}" ${o.required ? 'data-required="1"' : ''} class="${inputCls}" /></div>`;
}

function renderToolWidget(view, tool) {
  const dropBlock = tool.noFile ? '' : `
    <div id="drop" role="button" tabindex="0" aria-label="${escapeHtml(W.browse)}" class="dropzone rounded-none p-8 text-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-vermillon focus-visible:ring-offset-2">
      <input id="file" type="file" class="hidden" accept="${tool.accept}" multiple />
      <p class="font-display text-lg font-bold text-ink">${W.drag}</p>
      <p class="text-sm text-ink-soft mt-1">${W.browse}</p>
    </div>
    <ul id="files" class="mt-4 space-y-2"></ul>`;
  view.innerHTML = `
    ${dropBlock}

    ${tool.options.length ? `<div class="mt-6 grid gap-4 sm:grid-cols-2">${tool.options.map(optMarkup).join('')}</div>` : ''}

    ${tool.info ? '' : renameMarkup()}

    <div class="mt-6 flex items-center gap-4">
      <button id="go" ${tool.noFile ? '' : 'disabled'} class="btn-stamp rounded-none px-6 py-2.5 font-display font-bold disabled:opacity-40 disabled:cursor-not-allowed">${W.process}</button>
      <button id="cancel" type="button" hidden class="rounded-none border-[1.5px] border-line-ink px-4 py-2 text-sm text-ink-soft hover:border-vermillon hover:text-vermillon">${escapeHtml(W.cancel)}</button>
      <span id="status" class="text-sm text-ink-soft"></span>
    </div>
    <!-- Region annoncee separement du statut : le decompte d'une reprise change quatre fois
         par seconde, et le placer sur #status en ferait une litanie pour un lecteur d'ecran. -->
    <p id="reprise" role="status" aria-live="polite" class="mt-2 hidden text-sm text-ink-soft"></p>

    <div id="progress-wrap" class="mt-4 hidden">
      <div class="h-1.5 w-full overflow-hidden bg-line"><div id="progress" class="h-full w-0 bg-ink transition-all duration-150"></div></div>
    </div>

    <div id="error" class="mt-4 hidden border-[1.5px] border-red-700 bg-red-50 p-4 text-sm text-red-800"></div>
    <div id="result" class="mt-4 hidden border-[1.5px] border-bleu bg-bleu/5 p-4 text-sm text-bleu-ink"></div>
  `;
  wireTool(view, tool);
}

// ---------- Logique d'un outil ----------
function wireTool(view, tool) {
  let selected = [];
  const q = (s) => view.querySelector(s);
  const goBtn = q('#go');
  const statusEl = q('#status');
  const ui = {
    goBtn, statusEl, errEl: q('#error'), resEl: q('#result'),
    progWrap: q('#progress-wrap'), progBar: q('#progress'),
    cancelBtn: q('#cancel'), repriseEl: q('#reprise'),
  };

  const outEl = q('[data-outname]');
  const outHint = q('[data-outname-hint]');
  /**
   * Le nom proposé dépend des options choisies (format de sortie) ET du fichier déposé
   * (les filtres image conservent l'extension d'origine) : on le rafraîchit au lieu de le
   * figer. Et dès que le visiteur tape, on lui montre le nom FINAL — c'est la seule façon
   * de lui rendre visibles la troncature, l'assainissement et l'extension imposée.
   */
  const majAide = () => {
    if (!outEl) return;
    const apercu = nomApercu(view, tool, selected);
    outEl.placeholder = apercu;
    if (!outHint) return;
    if (outEl.disabled) { outHint.textContent = wr('renameBatch'); return; }
    const saisi = outEl.value.trim();
    outHint.textContent = saisi ? `→ ${nomFinal(saisi, apercu)}` : wr('renameHint');
  };
  view.querySelectorAll('[data-opt]').forEach((i) => i.addEventListener('change', majAide));
  if (outEl) outEl.addEventListener('input', majAide);
  majAide();

  view.querySelectorAll('input[type=range]').forEach((r) => {
    r.addEventListener('input', () => {
      const s = view.querySelector(`[data-rangeval="${r.dataset.opt}"]`);
      if (s) s.textContent = r.value;
    });
  });

  if (!tool.noFile) {
    const drop = q('#drop');
    const fileInput = q('#file');
    const filesEl = q('#files');

    const refresh = () => {
      filesEl.innerHTML = selected.map((f, i) => `
        <li class="flex items-center justify-between gap-3 border-[1.5px] border-line-ink bg-paper px-3 py-2">
          <span class="truncate text-sm text-ink">${escapeHtml(f.name)} <span class="text-ink-faint">· ${fmtBytes(f.size)}</span></span>
          <button data-rm="${i}" class="shrink-0 text-ink-faint hover:text-vermillon text-sm">${W.remove}</button>
        </li>`).join('');
      filesEl.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { selected.splice(+b.dataset.rm, 1); refresh(); }));
      goBtn.disabled = selected.length < (tool.min || 1);
      statusEl.textContent = selected.length ? W.selected(selected.length) : '';

      // Mode lot : chaque résultat prend le nom de SON fichier d'origine, un nom unique
      // n'aurait aucun sens. On neutralise le champ au lieu de le masquer, pour que le
      // visiteur voie POURQUOI il ne s'applique plus au lieu de le voir disparaître.
      // `nomVoulu` ignore de toute façon un champ désactivé : double sécurité.
      if (outEl) outEl.disabled = !tool.multiple && !tool.info && selected.length > 1;
      majAide();
    };

    /* Un fichier de 0 octet n'est jamais ce que le visiteur croit envoyer : c'est presque
       toujours un fichier OneDrive, Google Drive ou iCloud « disponible en ligne
       uniquement », que le navigateur n'a pas pu lire. On l'écarte
       ici, avant tout envoi, en disant pourquoi et quoi faire.
       Seulement pour les PDF, images, sons et QR : un texte vide, lui, a un sens — son
       empreinte sert à repérer un téléchargement tronqué, son décompte vaut zéro. */
    const refuseVide = /^\/api\/(pdf|image|audio|qr)\//.test(tool.endpoint || '');
    const addFiles = (list) => {
      ui.errEl.classList.add('hidden');
      const tous = Array.from(list);
      const vides = refuseVide ? tous.filter((f) => f.size === 0) : [];
      selected.push(...tous.filter((f) => !vides.includes(f)));
      refresh();
      if (vides.length) showError(ui.errEl, W.emptyFile(vides.map((f) => f.name).join(', ')));
    };

    drop.addEventListener('click', () => fileInput.click());
    // Accessibilité clavier (WCAG 2.1.1) : la zone est un role="button" focusable ;
    // Entrée/Espace ouvrent le sélecteur de fichiers (preventDefault sur Espace pour éviter le défilement).
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); fileInput.click(); }
    });
    // Remise à zéro après lecture : sinon, rechoisir le même fichier — exactement ce qu'on
    // conseille après un refus — ne déclenche aucun `change`, et rien ne se passe.
    fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
    ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('drag'); }));
    drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  }

  goBtn.addEventListener('click', () => submit(view, tool, selected, ui));
}

function guessExt(view, tool, files) {
  const fmt = view.querySelector('[data-opt="format"]');
  if (fmt) return `.${fmt.value}`;
  const orig = files[0] && files[0].name.split('.').pop();
  return orig ? `.${orig.toLowerCase()}` : '';
}
function defaultName(view, tool, files) {
  const base = tool.outName || 'resultat';
  return base.includes('.') ? base : base + guessExt(view, tool, files);
}

// ---------- Renommer le fichier reçu ----------

/**
 * Noms de périphériques MS-DOS que Windows réserve encore : l'Explorateur refuse « CON.pdf ».
 * On préfixe plutôt que de rejeter, pour ne pas perdre l'intention du visiteur.
 */
const NOMS_RESERVES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * Un nom peut MENTIR au visiteur : la marque U+202E inverse le sens de lecture et fait
 * afficher « facture<U+202E>gnp.exe » comme « facturexe.png » — un exécutable qui se
 * présente en image. Un caractère de contrôle, lui, tronque la boîte de téléchargement.
 *
 * Écrit en échappements et non en signes littéraux : ces caractères sont invisibles dans un
 * éditeur, donc impossibles à relire, et U+202E inverserait la lecture de cette ligne même.
 * Aucun tiret littéral non plus dans la classe — mal placé, il ouvrirait une plage et
 * mangerait les tirets des noms de fichiers.
 */
const INVISIBLES = /[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

function extensionDe(nom) {
  const m = /\.[A-Za-z0-9]{1,8}$/.exec(String(nom || ''));
  return m ? m[0].toLowerCase() : '';
}

/**
 * Tronque en OCTETS : un nom arabe ou chinois pèse deux à trois octets par signe, et c'est
 * l'octet que comptent ext4 (255) et NTFS. On itère par point de code pour ne jamais couper
 * une paire de substitution — un émoji coupé en deux donnerait un nom invalide.
 */
function tronquerOctets(s, maxOctets) {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= maxOctets) return s;
  let out = '';
  for (const car of s) {
    if (enc.encode(out + car).length > maxOctets) break;
    out += car;
  }
  return out;
}

/** Ce nom ne touche JAMAIS le disque du serveur : il ne sert qu'à l'attribut a.download. */
function assainirBase(saisi) {
  let s = String(saisi == null ? '' : saisi);
  s = s.split(/[/\\]/).pop();   // traversée de répertoire : on ne garde que le dernier segment
  s = s.replace(INVISIBLES, '');
  s = s.replace(/[<>:"|?*]/g, '');
  s = s.replace(/\s+/g, ' ');
  s = s.replace(/^[\s.]+/, '');  // un point initial cache le fichier sous Unix
  s = s.replace(/[\s.]+$/, '');  // Windows rogne silencieusement points et espaces finaux
  return s;
}

/**
 * Base saisie par le visiteur + extension RÉELLE de la sortie. L'extension du serveur gagne
 * toujours : « rapport.exe » sur une sortie PDF donne « rapport.pdf », pour qu'un nom ne
 * puisse jamais tromper sur le contenu.
 */
function nomFinal(saisi, nomDefaut) {
  const ext = extensionDe(nomDefaut);
  let base = assainirBase(saisi);
  // On ne retire le suffixe tapé que s'il EST une extension. Sans ce test, « facture 12.5 »
  // deviendrait « facture 12 » : on amputerait le nom voulu par le visiteur.
  const m = /\.[A-Za-z0-9]{1,8}$/.exec(base);
  if (m && (m[0].toLowerCase() === ext || /^\.[A-Za-z]/.test(m[0]))) {
    base = base.slice(0, -m[0].length).replace(/[\s.]+$/, '');
  }
  base = tronquerOctets(base, 120);
  if (!base) return nomDefaut;   // saisie entièrement vidée par l'assainissement
  if (NOMS_RESERVES.test(base)) base = `_${base}`;
  return base + ext;
}

/** Champ absent, vide ou désactivé → le nom d'origine, rendu à l'identique. */
function nomVoulu(view, nomDefaut) {
  const inp = view.querySelector('[data-outname]');
  const saisi = inp && !inp.disabled ? inp.value.trim() : '';
  return saisi ? nomFinal(saisi, nomDefaut) : nomDefaut;
}

/**
 * Outils dont l'extension dépend d'une OPTION et non de `outName`. Liste blanche par
 * identifiant : `guessExt` ne lit que [data-opt="format"] et se tromperait sur doc-convert
 * (dont l'option s'appelle « target ») comme sur pdf-page-numbers, qui a une option nommée
 * « format » dont les valeurs sont des gabarits de numérotation, pas des extensions.
 */
const OPT_EXT = {
  'img-convert': 'format', 'img-from-html': 'format', 'pdf-to-office': 'format',
  'doc-convert': 'target', 'audio-convert': 'format', 'audio-extract': 'format',
};

function nomApercu(view, tool, files) {
  const cle = OPT_EXT[tool.id];
  const sel = cle ? view.querySelector(`[data-opt="${cle}"]`) : null;
  if (sel && sel.value) return `${(tool.outName || 'resultat').replace(/\.[^.]+$/, '')}.${sel.value}`;
  return defaultName(view, tool, files);
}
function showError(el, msg) { el.textContent = `⚠ ${msg}`; el.classList.remove('hidden'); }

function collectOptions(view) {
  const entries = [];
  let valid = true;
  view.querySelectorAll('[data-opt]').forEach((inp) => {
    const v = inp.value;
    if (inp.dataset.required && !String(v).trim()) valid = false;
    if (v !== '' && v != null) entries.push([inp.dataset.opt, v]);
  });
  return { valid, entries };
}

// ---------- Reprise automatique des envois ----------

/** Le visiteur a appuyé sur Annuler. Une décision, jamais une panne : ni reprise, ni bandeau rouge. */
class ErreurAbandon extends Error {}
/** Rien n'est parti, ou la socket est morte PENDANT l'envoi. Rejouable sans conséquence. */
class ErreurReseau extends Error {}
/**
 * La socket est morte APRÈS le dernier octet : le serveur a le fichier et travaille encore.
 * NON rejouable — rien côté serveur n'interrompt un traitement quand le client disparaît, et
 * la file lourde n'a que deux places. Rejouer empilerait un second travail par-dessus le
 * premier : c'est ainsi que sept reprises manuelles peuvent mettre le site en 503 pour tout
 * le monde, y compris pour leur auteur.
 */
class ErreurTraitement extends Error {}
/** Porte le statut jusqu'à la couche de reprise, seule habilitée à décider de rejouer. */
class ErreurHttp extends Error {
  constructor(message, statut, retryAfter) { super(message); this.statut = statut; this.retryAfter = retryAfter; }
}

/**
 * Statuts rejoués. Liste BLANCHE, jamais liste noire : un statut inconnu n'est pas rejoué.
 *
 * Rejouer un 4xx applicatif ne peut RIEN changer — 400 fichier invalide, 413 trop volumineux,
 * 415 mauvais type, 422 PDF protégé sont des verdicts sur le fichier fourni, pas des accidents.
 * Le rejouer ferait payer au visiteur un second envoi pour lui réafficher la même erreur, ce
 * qui se lit « le site est cassé » au lieu de « votre PDF est protégé ».
 * 500 est absent à dessein : déterministe à fichier égal, il appelle un correctif, pas une
 * insistance qui occuperait une seconde fois un créneau sur deux.
 */
const REPRISE_STATUTS = new Set([408, 425, 429, 502, 503, 504]);

/**
 * Deux profils de recul, parce que les deux pannes n'ont pas le même remède. Une connexion
 * perdue se répare avec une connexion neuve : une seconde suffit. Un 503 vient de notre propre
 * file d'attente : y revenir à la seconde transforme une file pleine en bousculade.
 */
const RECUL_MS = { reseau: [1000, 3000], charge: [5000, 15000] };
const MAX_TENTATIVES = 3;             // envoi simple : deux reprises
const MAX_TENTATIVES_LOT = 2;         // en lot : une reprise, sur un budget partagé
const SILENCE_ENVOI_MS = 60000;       // immobilité de l'envoi au-delà de laquelle on le déclare mort
const PLAFOND_TRAITEMENT_MS = 330000; // au-dessus des 300 s de nginx, pour qu'il parle le premier
const PLAFOND_ATTENTE_MS = 60000;     // plafond dur de toute attente, Retry-After compris

/**
 * Gigue TOTALE, pas un plus-ou-moins dix pour cent : une panne réseau se termine à la même
 * seconde pour tout le monde, et sans étalement sur toute la fenêtre les navigateurs
 * repartiraient ensemble dans une file qui n'a que deux places.
 */
const gigue = (ms) => Math.round(ms * (0.5 + Math.random() * 0.5));

/** Attente décomptée, interruptible. Le retour du réseau accélère, mais ne décide jamais seul. */
function attendreEnDecomptant(ms, onAttente, ctl) {
  return new Promise((resolve, reject) => {
    const fin = Date.now() + ms;
    let tic;
    const stop = () => { clearInterval(tic); window.removeEventListener('online', vite); };
    const vite = () => { stop(); resolve(); };
    const battement = () => {
      const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      if (onAttente) onAttente(reste);
      if (reste <= 0) { stop(); resolve(); }
    };
    tic = setInterval(battement, 250);
    battement();
    window.addEventListener('online', vite);
    if (ctl) ctl.abort = () => { stop(); reject(new ErreurAbandon()); };
  });
}

/**
 * Envoie une requête ; renvoie une promesse {blob, name, contentType, isAttachment}.
 *
 * Pas de `xhr.timeout` : il bornerait l'échange ENTIER, envoi compris. À 100 Mo autorisés, un
 * plafond global couperait des envois qui aboutissent aujourd'hui sur une connexion lente.
 * On surveille donc le SILENCE, avec deux régimes : tant que l'envoi progresse, une immobilité
 * prolongée est un symptôme ; une fois le dernier octet parti, Ghostscript ou LibreOffice
 * travaillent légitimement plusieurs minutes sans émettre un octet.
 */
function sendOne(endpoint, fd, onProgress, ctl) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let phase = 'envoi';
    let mortSilencieuse = false;
    let veille;
    const armer = (ms) => { clearTimeout(veille); veille = setTimeout(() => { mortSilencieuse = true; xhr.abort(); }, ms); };
    const desarmer = () => clearTimeout(veille);

    xhr.open('POST', endpoint);
    xhr.responseType = 'blob';

    /* Débit lissé sur une fenêtre glissante. L'instantané saute d'un facteur dix entre deux
       paquets et donne un compteur illisible ; le cumul depuis le départ, lui, met une minute
       à refléter une connexion qui vient de s'effondrer. On garde donc les relevés des cinq
       dernières secondes, et l'on mesure la pente entre le plus ancien et le plus récent. */
    const releves = [];
    const FENETRE_MS = 5000;

    // Branché même sans onProgress : ce flux est la seule preuve que l'envoi avance encore.
    xhr.upload.onprogress = (e) => {
      armer(SILENCE_ENVOI_MS);
      if (!onProgress || !e.lengthComputable) return;
      const t = Date.now();
      releves.push({ t, o: e.loaded });
      while (releves.length > 2 && t - releves[0].t > FENETRE_MS) releves.shift();
      const premier = releves[0];
      const dt = (t - premier.t) / 1000;
      const octetsParSeconde = dt > 0.35 ? (e.loaded - premier.o) / dt : 0;
      onProgress({
        // Plafonné à 99 : arrondi, 99,5 % envoyés devenaient « 100 % » et basculaient
        // l'écran sur le compteur de traitement alors que l'envoi continuait — vingt-cinq
        // secondes sur 100 Mo à 20 ko/s. Seule la fin réelle de l'envoi (`upload.onload`)
        // annonce 100.
        pct: Math.min(99, Math.floor((e.loaded / e.total) * 100)),
        fait: e.loaded,
        total: e.total,
        octetsParSeconde,
        // Tant qu'on n'a pas de débit crédible, on ne prétend pas savoir combien de temps reste.
        resteSecondes: octetsParSeconde > 0 ? (e.total - e.loaded) / octetsParSeconde : 0,
      });
    };
    xhr.upload.onload = () => {
      phase = 'traitement';
      armer(PLAFOND_TRAITEMENT_MS);
      // Un petit envoi peut partir sans un seul événement de progression : sans ce signal,
      // l'écran resterait sur « Envoi… » pendant tout le traitement.
      if (onProgress) onProgress({ pct: 100, fait: 0, total: 0, octetsParSeconde: 0, resteSecondes: 0 });
    };

    // La phase compte autant ici que dans onabort : une socket qui meurt APRÈS le dernier
    // octet laisse le serveur en train de travailler sur le fichier, un créneau sur deux
    // occupé, et rien pour l'interrompre. Rejouer empilerait un second travail par-dessus.
    xhr.onerror = () => {
      desarmer();
      reject(phase === 'envoi' ? new ErreurReseau(W.netErr) : new ErreurTraitement(W.netErr));
    };
    // abort() ne déclenche NI onerror NI onload : sans ce gestionnaire, la promesse resterait
    // pendante à vie et le bouton « Traiter » ne se réactiverait jamais.
    xhr.onabort = () => {
      desarmer();
      if (!mortSilencieuse) { reject(new ErreurAbandon()); return; }
      reject(phase === 'envoi' ? new ErreurReseau(W.netErr) : new ErreurTraitement(W.netErr));
    };
    xhr.onload = async () => {
      desarmer();
      if (xhr.status >= 200 && xhr.status < 300) {
        const cd = xhr.getResponseHeader('Content-Disposition');
        resolve({
          blob: xhr.response,
          name: filenameFrom(cd),
          contentType: xhr.getResponseHeader('Content-Type') || '',
          isAttachment: /attachment/i.test(cd || ''),
        });
        return;
      }
      let msg = W.errStatus(xhr.status);
      try { const j = JSON.parse(await xhr.response.text()); if (j && j.message) msg = j.message; } catch { /* non-JSON */ }
      const ra = parseInt(xhr.getResponseHeader('Retry-After') || '', 10);
      reject(new ErreurHttp(msg, xhr.status, Number.isFinite(ra) ? ra : 0));
    };

    if (ctl) ctl.abort = () => xhr.abort();
    armer(SILENCE_ENVOI_MS);
    xhr.send(fd);
  });
}

/**
 * Rejoue un envoi tant qu'il échoue pour une raison qui peut changer.
 *
 * Le FormData se réenvoie tel quel : XHR le sérialise à chaque `send`, il n'est pas consommé
 * comme le corps d'un `fetch`.
 */
async function envoyerAvecReprise(endpoint, fd, opts = {}) {
  const { onProgress, onReprise, onAttente, ctl, max = MAX_TENTATIVES } = opts;
  for (let tentative = 1; ; tentative += 1) {
    try {
      return await sendOne(endpoint, fd, onProgress, ctl);
    } catch (e) {
      if (e instanceof ErreurAbandon) throw e;
      const rejouable = e instanceof ErreurReseau
        || (e instanceof ErreurHttp && REPRISE_STATUTS.has(e.statut));
      if (!rejouable || tentative >= max) throw e;

      // Un 429 sans délai annoncé, ou avec un délai plus long que notre plafond, ne se rejoue
      // pas : mieux vaut rendre la main au visiteur que le faire patienter sans rien lui dire.
      if (e instanceof ErreurHttp && e.statut === 429
          && !(e.retryAfter > 0 && e.retryAfter * 1000 <= PLAFOND_ATTENTE_MS)) throw e;

      const profil = (e instanceof ErreurHttp && (e.statut === 429 || e.statut === 503)) ? 'charge' : 'reseau';
      const bornes = RECUL_MS[profil];
      // Plafond DUR : Retry-After vient de l'extérieur, et un intermédiaire annonçant 86400
      // ferait tourner le décompte une journée entière avec le bouton désactivé.
      const base = Math.min(
        e.retryAfter ? e.retryAfter * 1000 : bornes[Math.min(tentative - 1, bornes.length - 1)],
        PLAFOND_ATTENTE_MS,
      );
      if (onReprise) onReprise(tentative + 1, max);
      await attendreEnDecomptant(gigue(base), onAttente, ctl);
    }
  }
}

/* ═══ TRAITEMENT LOCAL — début ══════════════════════════════════════════════
   Certains outils n'ont aucun besoin du serveur : fusionner des PDF, c'est recopier des
   pages d'un document dans un autre, et le navigateur en est parfaitement capable.

   Pourquoi cela compte : une connexion ordinaire descend vite et monte lentement. Sur un
   réseau chargé, envoyer quelques mégaoctets prend plusieurs minutes.

   D'où l'échange que fait ce bloc : 206 ko DESCENDUS une seule fois, puis mis en cache,
   au lieu de tous les fichiers MONTÉS à chaque usage. Et le fichier ne quitte plus l'appareil, ce qui
   rend enfin littérale la promesse affichée sur chaque page.

   Le serveur reste le filet : à la moindre difficulté — bibliothèque qui ne se charge pas,
   PDF chiffré, navigateur trop ancien — on repart par la voie habituelle. Ce bloc ne peut
   donc rien casser ; au pire il ne sert pas. */

/**
 * Charge pdf-lib à la demande.
 *
 * On prend la copie de `/vendor/`, qui est DÉJÀ là : l'éditeur et le générateur de documents
 * l'importent depuis des mois. En vendre une seconde dans `/assets/` aurait été un doublon de
 * 525 ko par déploiement — et surtout un doublon qui se met MOINS bien en cache, `/vendor/`
 * recevant « max-age=30 jours, immutable » quand `/assets/` n'a qu'une heure (voir app.ts).
 * Un visiteur venu de « Signer un PDF » a donc déjà le fichier ; il ne retéléchargera rien.
 *
 * `import()` mémorise lui-même son résultat : inutile de tenir un cache à la main. Un échec
 * reste mémorisé pour la durée de la page, ce qui est le bon défaut — on ne veut pas retenter
 * un téléchargement de 200 ko à chaque clic sur une connexion qui vient de le refuser.
 */
function chargerPdfLib() {
  return import('/vendor/pdf-lib/pdf-lib.esm.min.js');
}

/**
 * Fusionne dans l'ordre affiché à l'écran. `onEtape` sert à faire avancer la barre : sur
 * vingt fiches de cours, une barre immobile redonnerait exactement l'impression de blocage
 * qu'on cherche à supprimer.
 */
async function fusionnerLocalement(files, onEtape, ctl) {
  // Copie DÈS L'ENTRÉE, en plus de celle que prend l'appelant. La sélection est un tableau
  // vivant que les boutons « retirer » modifient en place, et cette boucle la parcourt
  // pendant plusieurs secondes : une seule des deux protections suffirait, mais celle-ci
  // tient même si un futur appelant oublie la sienne. Un document amputé téléchargé sans
  // avertissement est le pire des résultats — pire qu'une erreur.
  const liste = Array.from(files);
  const { PDFDocument } = await chargerPdfLib();
  const sortie = await PDFDocument.create();
  for (let i = 0; i < liste.length; i += 1) {
    const src = await PDFDocument.load(await liste[i].arrayBuffer());
    const pages = await sortie.copyPages(src, src.getPageIndices());
    for (const p of pages) sortie.addPage(p);
    if (onEtape) onEtape(Math.round(((i + 1) / liste.length) * 100));
    // Une respiration entre deux fichiers : sans elle, l'onglet se fige et la barre ne bouge
    // qu'à la toute fin, ce qui revient au défaut de départ. C'est aussi le seul endroit où
    // l'on peut honorer une annulation : le travail d'un fichier n'est pas interruptible.
    await new Promise((r) => setTimeout(r, 0));
    if (ctl && ctl.annule) throw new ErreurAbandon();
  }
  return new Blob([await sortie.save()], { type: 'application/pdf' });
}

/**
 * Les outils qui savent se passer du serveur, et à quelles conditions.
 * `possible` doit rester STRICT : mieux vaut passer par le serveur à tort que produire un
 * résultat faux sur l'appareil du visiteur.
 */
const OUTILS_LOCAUX = {
  'pdf-merge': {
    // Aucune option à honorer côté serveur, et au moins deux PDF : sinon, voie normale.
    // La borne de taille n'est pas décorative : mesuré, le pic de mémoire atteint environ
    // TROIS FOIS la taille d'entrée — les tampons lus restent retenus par le document de
    // sortie jusqu'au `save()`, qui en ajoute une copie. Aux limites du site (20 × 100 Mo),
    // on demanderait six gigaoctets à un téléphone, et l'onglet mourrait sans qu'aucun
    // `catch` ne s'exécute : le repli lui-même ne nous sauverait pas. Au-delà de 80 Mo, on
    // laisse donc faire le serveur, qui est dimensionné pour ça.
    possible: (files, entries) => entries.length === 0
      && files.length >= 2
      && files.every((f) => /\.pdf$/i.test(f.name))
      && files.reduce((n, f) => n + f.size, 0) <= 80 * 1024 * 1024,
    faire: fusionnerLocalement,
  },
};

/* ═══ TRAITEMENT LOCAL — fin ════════════════════════════════════════════════ */

function submit(view, tool, files, ui) {
  ui.errEl.classList.add('hidden');
  ui.resEl.className = 'mt-4 hidden border-[1.5px] border-bleu bg-bleu/5 p-4 text-sm text-bleu-ink';

  const { valid, entries } = collectOptions(view);
  if (!valid) { showError(ui.errEl, W.required); return; }

  // Outils mono-entrée + plusieurs fichiers → traitement par lot (1 requête par fichier).
  // Les outils « information » affichent un résultat in-page : pas de lot, on traite le 1er fichier.
  if (!tool.noFile && !tool.multiple && !tool.info && files.length > 1) {
    return runBatch(view, tool, files, ui, entries);
  }

  // Voie locale : si l'outil sait se passer du serveur, on essaie d'abord. Le moindre
  // accroc rebascule sur l'envoi habituel — le visiteur ne doit jamais y perdre.
  const local = OUTILS_LOCAUX[tool.id];
  if (local && !tool.noFile && local.possible(files, entries)) {
    /* `files` est le tableau VIVANT de la sélection : les boutons « retirer » et la zone de
       dépôt le modifient en place, et ils restent actifs pendant le traitement. La voie
       serveur y est insensible — son FormData est bâti d'un seul tenant — mais la fusion
       locale, elle, le parcourt pendant plusieurs secondes avec une pause par fichier.
       Retirer un fichier en cours de route produisait alors un document AMPUTÉ, téléchargé
       sans le moindre avertissement. On travaille donc sur une copie figée.
       Le verrou, lui, empêche un second lancement pendant le premier : `refresh()` réactive
       le bouton « Traiter » dès qu'on touche à la liste. */
    const fige = files.slice();
    if (ui.localEnCours) return;
    ui.localEnCours = true;
    ui.goBtn.disabled = true;
    ui.progWrap.classList.remove('hidden');
    ui.progBar.style.width = '0%';
    ui.statusEl.textContent = W.localProc;
    const direReprise = (txt) => {
      if (!ui.repriseEl) return;
      ui.repriseEl.textContent = txt;
      ui.repriseEl.classList.toggle('hidden', !txt);
    };
    const ctlLocal = { annule: false };
    const stopper = () => { ctlLocal.annule = true; };
    if (ui.cancelBtn) { ui.cancelBtn.hidden = false; ui.cancelBtn.addEventListener('click', stopper); }
    const finir = () => {
      ui.localEnCours = false;
      ui.goBtn.disabled = false;
      ui.statusEl.textContent = '';
      if (ui.cancelBtn) { ui.cancelBtn.hidden = true; ui.cancelBtn.removeEventListener('click', stopper); }
    };
    // `then(ok, ko)` et non `then(ok).catch(ko)` : chaîner le catch APRÈS le then ferait
    // repartir vers le serveur si le gestionnaire de succès échouait — le visiteur aurait
    // alors DEUX téléchargements, et un fichier envoyé juste après qu'on lui a promis le
    // contraire.
    local.faire(fige, (pct) => { ui.progBar.style.width = `${pct}%`; }, ctlLocal)
      .then((blob) => {
        const dn = nomVoulu(view, defaultName(view, tool, fige));
        triggerDownload(blob, dn);
        ui.resEl.classList.remove('hidden');
        ui.resEl.innerHTML = W.doneLocal(escapeHtml(dn), fmtBytes(blob.size));
        finir();
        setTimeout(() => ui.progWrap.classList.add('hidden'), 600);
      }, (e) => {
        // Un abandon est une décision du visiteur : le renvoyer au serveur reviendrait à
        // passer outre. On s'arrête, comme le fait la voie normale.
        if (e instanceof ErreurAbandon) { finir(); direReprise(W.canceled); return; }
        // Pour tout le reste, rien n'est dit : de son point de vue l'outil fonctionne,
        // simplement par l'autre chemin. Annoncer un échec qu'on rattrape n'inquiète
        // que pour rien.
        ui.localEnCours = false;
        if (ui.cancelBtn) { ui.cancelBtn.hidden = true; ui.cancelBtn.removeEventListener('click', stopper); }
        ui.progBar.style.width = '0%';
        envoyerAuServeur();
      });
    return;
  }

  envoyerAuServeur();

  function envoyerAuServeur() {
  const fd = new FormData();
  if (!tool.noFile) {
    const field = tool.multiple ? 'files' : 'file';
    const toSend = tool.info && !tool.multiple ? files.slice(0, 1) : files;
    toSend.forEach((f) => fd.append(field, f));
  }
  entries.forEach(([k, v]) => fd.append(k, v));

  ui.goBtn.disabled = true;
  ui.progWrap.classList.remove('hidden');
  ui.progBar.style.width = '0%';
  ui.statusEl.textContent = W.uploading;

  // Le contrôleur porte la fonction d'abandon posée par l'envoi en cours ou par l'attente
  // entre deux tentatives : sans lui, une reprise automatique retirerait au visiteur le
  // dernier pouvoir qui lui restait, celui de s'arrêter.
  const ctl = { abort: null };
  const annuler = () => { if (ctl.abort) ctl.abort(); };
  if (ui.cancelBtn) { ui.cancelBtn.hidden = false; ui.cancelBtn.addEventListener('click', annuler); }
  const direReprise = (txt) => {
    if (!ui.repriseEl) return;
    ui.repriseEl.textContent = txt;
    ui.repriseEl.classList.toggle('hidden', !txt);
  };

  /* Le temps de traitement, compté à l'écran : un texte figé ne se distingue pas d'une page
     plantée. Un compteur qui avance prouve que le travail continue,
     et passé quinze secondes on dit explicitement de ne pas fermer la page. */
  let chrono = null;
  const arreterChrono = () => { if (chrono) { clearInterval(chrono); chrono = null; } };
  const demarrerChrono = () => {
    if (chrono) return;
    const debut = Date.now();
    const dire = () => {
      const s = Math.round((Date.now() - debut) / 1000);
      ui.statusEl.textContent = s < 3 ? W.processing : W.processingFor(s) + (s >= 15 ? W.stillWorking : '');
    };
    dire();
    chrono = setInterval(dire, 1000);
  };

  envoyerAvecReprise(tool.endpoint, fd, {
    ctl,
    onProgress: (p) => {
      ui.progBar.style.width = `${p.pct}%`;
      if (p.pct >= 100) { demarrerChrono(); return; }
      arreterChrono();
      /* Sur une connexion lente, une barre muette pendant plusieurs minutes ne se distingue pas
         d'un blocage.
         On montre donc ce qui est parti, à quelle vitesse, et ce qu'il reste. */
      // Tant que la fenêtre de mesure n'a pas de quoi calculer une pente, on montre ce
      // qu'on sait — les octets partis — sans inventer un débit. « 0 o/s » au démarrage
      // ferait croire à un envoi arrêté à la seconde même où il commence.
      ui.statusEl.textContent = p.octetsParSeconde > 0
        ? W.sending(fmtBytes(p.fait), fmtBytes(p.total), fmtBytes(Math.round(p.octetsParSeconde)),
          resteEnMots(p.resteSecondes))
        : `${W.uploading} ${fmtBytes(p.fait)} / ${fmtBytes(p.total)}`;
    },
    // Une nouvelle tentative renvoie tout depuis le début : laisser la barre à 100 %
    // ferait croire à un blocage juste avant la fin.
    onReprise: (n, t) => {
      arreterChrono();
      ui.progBar.style.width = '0%';
      ui.statusEl.textContent = '';
      direReprise(W.retrying(n, t));
    },
    onAttente: (s) => direReprise(W.retryIn(s)),
  })
    .then(async ({ blob, name, contentType, isAttachment }) => {
      // Réponse « information » (JSON sans pièce jointe) → affichage in-page.
      if (/application\/json/i.test(contentType) && !isAttachment) {
        let data;
        try { data = JSON.parse(await blob.text()); }
        catch { showError(ui.errEl, W.errStatus(0)); return; }
        renderResultPanel(ui.resEl, tool, data);
        return;
      }
      const dn = nomVoulu(view, name || defaultName(view, tool, files));
      triggerDownload(blob, dn);
      ui.resEl.classList.remove('hidden');
      ui.resEl.innerHTML = W.done(escapeHtml(dn), fmtBytes(blob.size));
    })
    // Un abandon est une décision du visiteur, pas une panne : il n'a rien à faire dans le
    // bandeau rouge des erreurs, qui laisserait croire que le site a échoué.
    .catch((e) => {
      if (e instanceof ErreurAbandon) { direReprise(W.canceled); return; }
      showError(ui.errEl, e.message);
    })
    .finally(() => {
      arreterChrono();
      ui.goBtn.disabled = false;
      ui.statusEl.textContent = '';
      if (ui.cancelBtn) { ui.cancelBtn.hidden = true; ui.cancelBtn.removeEventListener('click', annuler); }
      setTimeout(() => ui.progWrap.classList.add('hidden'), 600);
    });
  }
}

function runBatch(view, tool, files, ui, entries) {
  ui.goBtn.disabled = true;
  ui.progWrap.classList.add('hidden');
  ui.resEl.className = 'mt-4 border-[1.5px] border-line-ink bg-paper p-4 text-sm text-ink';
  ui.resEl.innerHTML = `<div class="font-display font-bold mb-2 text-ink">${W.batch(files.length)}</div><ul id="batch-list" class="space-y-1"></ul>`;
  const list = ui.resEl.querySelector('#batch-list');
  const items = files.map((f) => {
    const li = document.createElement('li');
    li.textContent = `⏳ ${f.name}`;
    li.className = 'text-ink-soft';
    list.appendChild(li);
    return li;
  });

  // Le contrôleur d'abandon vaut ici plus encore qu'en envoi simple : c'est le mode où
  // l'attente est la plus longue, donc celui où retirer le bouton serait le plus pénible.
  const ctl = { abort: null };
  let arrete = false;
  const annuler = () => { arrete = true; if (ctl.abort) ctl.abort(); };
  if (ui.cancelBtn) { ui.cancelBtn.hidden = false; ui.cancelBtn.addEventListener('click', annuler); }

  (async () => {
    let ok = 0;
    // Budget de reprises PARTAGÉ, et non par fichier : vingt fichiers à trois tentatives
    // chacun, c'est soixante envois lancés dans une file d'attente qui n'a que deux places.
    // Une reprise par fichier en moyenne suffit à absorber une perte passagère.
    let budget = Math.max(2, Math.ceil(files.length / 2));
    let echecsReseauDaffilee = 0;

    for (let i = 0; i < files.length; i += 1) {
      if (arrete) {
        items[i].textContent = `— ${files[i].name} — ${wr('notTried')}`;
        items[i].className = 'text-ink-faint';
        continue;
      }
      items[i].textContent = `… ${files[i].name}`;
      const fd = new FormData();
      fd.append('file', files[i]);
      entries.forEach(([k, v]) => fd.append(k, v));
      try {
        const { blob, name } = await envoyerAvecReprise(tool.endpoint, fd, {
          ctl,
          max: budget > 0 ? MAX_TENTATIVES_LOT : 1,
          onReprise: () => { budget -= 1; },
        });
        echecsReseauDaffilee = 0;
        const base = files[i].name.replace(/\.[^.]+$/, '');
        const ext = name && name.includes('.') ? name.slice(name.lastIndexOf('.')) : guessExt(view, tool, [files[i]]);
        triggerDownload(blob, name || `${base}${ext}`);
        items[i].textContent = `✓ ${files[i].name} → ${W.dl}`;
        items[i].className = 'text-bleu font-semibold';
        ok += 1;
      } catch (e) {
        if (e instanceof ErreurAbandon) { arrete = true; }
        items[i].textContent = `✗ ${files[i].name} — ${e instanceof ErreurAbandon ? wr('canceled') : e.message}`;
        items[i].className = 'text-vermillon font-semibold';
        // Coupe-circuit. Deux échecs réseau de suite, ou un 503, disent la même chose : ce
        // n'est pas ce fichier qui pose problème. Continuer ne ferait qu'aggraver la file
        // et infliger au visiteur dix-huit échecs de plus avant de lui rendre la main.
        if (e instanceof ErreurReseau) echecsReseauDaffilee += 1;
        else if (e instanceof ErreurHttp && e.statut === 503) echecsReseauDaffilee = 2;
        else echecsReseauDaffilee = 0;
        if (echecsReseauDaffilee >= 2) arrete = true;
      }
    }
    const summary = document.createElement('div');
    summary.className = `mt-2 font-display font-bold ${ok === files.length ? 'text-bleu' : 'text-vermillon'}`;
    summary.textContent = W.processed(ok, files.length);
    ui.resEl.appendChild(summary);
    ui.goBtn.disabled = false;
    if (ui.cancelBtn) { ui.cancelBtn.hidden = true; ui.cancelBtn.removeEventListener('click', annuler); }
  })();
}

// ---------- Éditeur visuel (Z7) — entrée légère + chargement à la demande ----------
const EDITOR_TOOLS = { 'pdf-edit': 'edit', 'pdf-organize': 'pages', 'pdf-sign': 'sign', 'pdf-redact': 'redact', 'pdf-crop': 'crop', 'pdf-fill-form': 'fill', 'pdf-compare': 'compare', 'pdf-watermark': 'ov:watermark', 'pdf-page-numbers': 'ov:page-numbers', 'pdf-header-footer': 'ov:header-footer', 'img-crop': 'img:crop', 'img-rotate': 'img', 'img-blur-region': 'img:blur', 'priv-redact': 'img:redact', 'img-watermark': 'img:text', 'img-meme': 'img:text', 'img-to-gif': 'gif', 'qr-generate': 'qr', 'calc-percent': 'calc:percent', 'calc-dates': 'calc:dates', 'calc-tva': 'calc:tva', 'calc-tip': 'calc:tip', 'calc-roman': 'calc:roman', 'calc-towords': 'calc:towords', 'doc-quittance': 'doc:quittance', 'doc-attestation': 'doc:attestation', 'doc-facture': 'doc:facture', 'doc-cv': 'doc:cv' };
const PM_STR = {
  fr: { entryTitle: 'Organiser les pages d’un PDF', title: 'Organiser les pages', subtitle: 'Pages PDF', close: 'Fermer', save: 'Enregistrer', hint: 'Glissez une page pour la déplacer.', rotate: 'Pivoter', del: 'Supprimer', reset: 'Tout rétablir', privacy: '100 % dans votre navigateur — rien n’est envoyé', loading: 'Chargement du PDF…', error: 'Impossible d’ouvrir ce PDF.', empty: 'Toutes les pages ont été supprimées — rétablissez-en au moins une.' },
  en: { entryTitle: 'Organize a PDF’s pages', title: 'Organize pages', subtitle: 'PDF pages', close: 'Close', save: 'Save', hint: 'Drag a page to move it.', rotate: 'Rotate', del: 'Delete', reset: 'Reset all', privacy: '100% in your browser — nothing is uploaded', loading: 'Loading PDF…', error: 'Could not open this PDF.', empty: 'All pages were removed — restore at least one.' },
  es: { entryTitle: 'Organizar las páginas de un PDF', title: 'Organizar páginas', subtitle: 'Páginas PDF', close: 'Cerrar', save: 'Guardar', hint: 'Arrastra una página para moverla.', rotate: 'Girar', del: 'Eliminar', reset: 'Restablecer todo', privacy: '100 % en tu navegador — no se envía nada', loading: 'Cargando el PDF…', error: 'No se pudo abrir este PDF.', empty: 'Se eliminaron todas las páginas — restablece al menos una.' },
  ar: { entryTitle: 'تنظيم صفحات ملف PDF', title: 'تنظيم الصفحات', subtitle: 'صفحات PDF', close: 'إغلاق', save: 'حفظ', hint: 'اسحب صفحة لتحريكها.', rotate: 'تدوير', del: 'حذف', reset: 'إعادة ضبط الكل', privacy: '100% في متصفحك — لا يتم إرسال أي شيء', loading: 'جارٍ تحميل ملف PDF…', error: 'تعذّر فتح ملف PDF هذا.', empty: 'تم حذف جميع الصفحات — استعِد صفحة واحدة على الأقل.' },
  zh: { entryTitle: '整理 PDF 的页面', title: '整理页面', subtitle: 'PDF 页面', close: '关闭', save: '保存', hint: '拖动页面即可移动。', rotate: '旋转', del: '删除', reset: '全部重置', privacy: '100% 在您的浏览器中完成 — 不上传任何内容', loading: '正在加载 PDF…', error: '无法打开此 PDF。', empty: '所有页面均已删除 — 请至少恢复一页。' },
  tr: { entryTitle: 'Bir PDF’nin sayfalarını düzenleyin', title: 'Sayfaları düzenle', subtitle: 'PDF sayfaları', close: 'Kapat', save: 'Kaydet', hint: 'Taşımak için bir sayfayı sürükleyin.', rotate: 'Döndür', del: 'Sil', reset: 'Tümünü sıfırla', privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', loading: 'PDF yükleniyor…', error: 'Bu PDF açılamadı.', empty: 'Tüm sayfalar kaldırıldı — en az birini geri yükleyin.' },
};
const EDITOR_STR = {
  "fr": {
    "importTitle": "Importer un PDF à modifier",
    "importDesc": "Glissez votre PDF ici, ou cliquez pour le choisir.",
    "importBtn": "Sélectionner le PDF",
    "privacy": "🔒 100 % dans votre navigateur — votre fichier n’est jamais envoyé.",
    "opening": "Ouverture de l’éditeur…",
    "ed": {
      "title": "Éditeur visuel",
      "subtitle": "Modifier PDF",
      "close": "Fermer",
      "save": "Enregistrer",
      "soon": "bientôt",
      "fit": "Ajuster",
      "zoomIn": "Zoom avant",
      "zoomOut": "Zoom arrière",
      "prev": "Page précédente",
      "next": "Page suivante",
      "undo": "Annuler",
      "redo": "Rétablir",
      "select": "Sélectionner",
      "text": "Texte",
      "image": "Image",
      "rect": "Rectangle",
      "ellipse": "Ellipse",
      "line": "Ligne",
      "highlight": "Surligner",
      "draw": "Dessin libre",
      "del": "Supprimer",
      "color": "Couleur",
      "size": "Taille",
      "newtext": "Votre texte",
      "privacy": "100 % dans votre navigateur — rien n’est envoyé",
      "loading": "Chargement du PDF…",
      "error": "Impossible d’ouvrir ce PDF."
    }
  },
  "en": {
    "importTitle": "Import a PDF to edit",
    "importDesc": "Drag your PDF here, or click to choose one.",
    "importBtn": "Select PDF",
    "privacy": "🔒 100% in your browser — your file is never uploaded.",
    "opening": "Opening the editor…",
    "ed": {
      "title": "Visual editor",
      "subtitle": "Edit PDF",
      "close": "Close",
      "save": "Save",
      "soon": "soon",
      "fit": "Fit",
      "zoomIn": "Zoom in",
      "zoomOut": "Zoom out",
      "prev": "Previous page",
      "next": "Next page",
      "undo": "Undo",
      "redo": "Redo",
      "select": "Select",
      "text": "Text",
      "image": "Image",
      "rect": "Rectangle",
      "ellipse": "Ellipse",
      "line": "Line",
      "highlight": "Highlight",
      "draw": "Free draw",
      "del": "Delete",
      "color": "Color",
      "size": "Size",
      "newtext": "Your text",
      "privacy": "100% in your browser — nothing is uploaded",
      "loading": "Loading PDF…",
      "error": "Couldn't open this PDF."
    }
  },
  "es": {
    "importTitle": "Importar un PDF para editar",
    "importDesc": "Arrastra tu PDF aquí o haz clic para seleccionarlo.",
    "importBtn": "Seleccionar el PDF",
    "privacy": "🔒 100 % en tu navegador — tu archivo nunca se sube.",
    "opening": "Abriendo el editor…",
    "ed": {
      "title": "Editor visual",
      "subtitle": "Editar PDF",
      "close": "Cerrar",
      "save": "Guardar",
      "soon": "próximamente",
      "fit": "Ajustar",
      "zoomIn": "Acercar",
      "zoomOut": "Alejar",
      "prev": "Página anterior",
      "next": "Página siguiente",
      "undo": "Deshacer",
      "redo": "Rehacer",
      "select": "Seleccionar",
      "text": "Texto",
      "image": "Imagen",
      "rect": "Rectángulo",
      "ellipse": "Elipse",
      "line": "Línea",
      "highlight": "Resaltar",
      "draw": "Dibujo libre",
      "del": "Eliminar",
      "color": "Color",
      "size": "Tamaño",
      "newtext": "Tu texto",
      "privacy": "100 % en tu navegador — no se envía nada",
      "loading": "Cargando el PDF…",
      "error": "No se puede abrir este PDF."
    }
  },
  "ar": {
    "importTitle": "استورِد ملف PDF لتحريره",
    "importDesc": "اسحب ملف PDF إلى هنا، أو انقر لاختياره.",
    "importBtn": "اختيار ملف PDF",
    "privacy": "🔒 يجري كل شيء داخل متصفحك بنسبة 100% — ولا يُرفَع ملفك أبدًا.",
    "opening": "جارٍ فتح المحرّر…",
    "ed": {
      "title": "المحرّر البصري",
      "subtitle": "تحرير PDF",
      "close": "إغلاق",
      "save": "حفظ",
      "soon": "قريبًا",
      "fit": "ملاءمة",
      "zoomIn": "تكبير",
      "zoomOut": "تصغير",
      "prev": "الصفحة السابقة",
      "next": "الصفحة التالية",
      "undo": "تراجع",
      "redo": "إعادة",
      "select": "تحديد",
      "text": "نص",
      "image": "صورة",
      "rect": "مستطيل",
      "ellipse": "بيضاوي",
      "line": "خط",
      "highlight": "تظليل",
      "draw": "رسم حر",
      "del": "حذف",
      "color": "اللون",
      "size": "الحجم",
      "newtext": "اكتب نصك هنا",
      "privacy": "يجري كل شيء داخل متصفحك بنسبة 100% — لا يُرسَل أي شيء",
      "loading": "جارٍ تحميل ملف PDF…",
      "error": "تعذّر فتح ملف PDF هذا."
    }
  },
  "zh": {
    "importTitle": "导入要编辑的 PDF",
    "importDesc": "将你的 PDF 拖到这里，或点击进行选择。",
    "importBtn": "选择 PDF",
    "privacy": "🔒 100% 在你的浏览器中完成——你的文件绝不会被上传。",
    "opening": "正在打开编辑器…",
    "ed": {
      "title": "可视化编辑器",
      "subtitle": "编辑 PDF",
      "close": "关闭",
      "save": "保存",
      "soon": "即将推出",
      "fit": "适应",
      "zoomIn": "放大",
      "zoomOut": "缩小",
      "prev": "上一页",
      "next": "下一页",
      "undo": "撤销",
      "redo": "重做",
      "select": "选择",
      "text": "文字",
      "image": "图片",
      "rect": "矩形",
      "ellipse": "椭圆",
      "line": "直线",
      "highlight": "高亮",
      "draw": "自由绘图",
      "del": "删除",
      "color": "颜色",
      "size": "大小",
      "newtext": "你的文字",
      "privacy": "100% 在你的浏览器中完成——不会上传任何内容",
      "loading": "正在加载 PDF…",
      "error": "无法打开此 PDF。"
    }
  },
  "tr": {
    "importTitle": "Düzenlemek için bir PDF içe aktarın",
    "importDesc": "PDF'inizi buraya sürükleyin veya seçmek için tıklayın.",
    "importBtn": "PDF Seç",
    "privacy": "🔒 %100 tarayıcınızda — dosyanız asla gönderilmez.",
    "opening": "Düzenleyici açılıyor…",
    "ed": {
      "title": "Görsel Düzenleyici",
      "subtitle": "PDF Düzenle",
      "close": "Kapat",
      "save": "Kaydet",
      "soon": "yakında",
      "fit": "Sığdır",
      "zoomIn": "Yakınlaştır",
      "zoomOut": "Uzaklaştır",
      "prev": "Önceki sayfa",
      "next": "Sonraki sayfa",
      "undo": "Geri al",
      "redo": "Yinele",
      "select": "Seç",
      "text": "Metin",
      "image": "Görsel",
      "rect": "Dikdörtgen",
      "ellipse": "Elips",
      "line": "Çizgi",
      "highlight": "Vurgula",
      "draw": "Serbest çizim",
      "del": "Sil",
      "color": "Renk",
      "size": "Boyut",
      "newtext": "Metniniz",
      "privacy": "%100 tarayıcınızda — hiçbir şey gönderilmez",
      "loading": "PDF yükleniyor…",
      "error": "Bu PDF açılamadı."
    }
  }
};
// i18n des DEUX zones de dépôt du comparateur de PDF (entrée à deux fichiers).
const CMP_ENTRY_STR = {
  fr: { labelA: 'PDF original (A)', labelB: 'PDF modifié (B)', choose: 'Glissez le PDF ici, ou cliquez', hint: 'Importez les deux PDF pour lancer la comparaison.', opening: 'Ouverture du comparateur…' },
  en: { labelA: 'Original PDF (A)', labelB: 'Modified PDF (B)', choose: 'Drag the PDF here, or click', hint: 'Provide both PDFs to start the comparison.', opening: 'Opening the comparator…' },
  es: { labelA: 'PDF original (A)', labelB: 'PDF modificado (B)', choose: 'Arrastra el PDF aquí o haz clic', hint: 'Importa ambos PDF para iniciar la comparación.', opening: 'Abriendo el comparador…' },
  ar: { labelA: 'PDF الأصلي (A)', labelB: 'PDF المعدّل (B)', choose: 'اسحب ملف PDF إلى هنا، أو انقر', hint: 'استورِد كلا ملفي PDF لبدء المقارنة.', opening: 'جارٍ فتح أداة المقارنة…' },
  zh: { labelA: '原始 PDF (A)', labelB: '修改后 PDF (B)', choose: '将 PDF 拖到这里，或点击', hint: '导入两个 PDF 以开始比较。', opening: '正在打开比较器…' },
  tr: { labelA: 'Orijinal PDF (A)', labelB: 'Değiştirilmiş PDF (B)', choose: 'PDF’i buraya sürükleyin veya tıklayın', hint: 'Karşılaştırmayı başlatmak için iki PDF’i de ekleyin.', opening: 'Karşılaştırıcı açılıyor…' },
};
function mountEditorEntry(view, kind) {
  const S = EDITOR_STR[LANG] || EDITOR_STR.fr;
  // Outils SANS fichier d'entrée (ex. générateur de QR) : on ouvre l'éditeur DIRECTEMENT,
  // sans zone de dépôt. Le conteneur #view reste en place ; l'éditeur se monte en plein écran.
  if (kind === 'qr') {
    if (!document.getElementById('ed-css')) {
      const l = document.createElement('link'); l.id = 'ed-css'; l.rel = 'stylesheet'; l.href = '/editor/editor.css'; document.head.appendChild(l);
    }
    const rtl = document.documentElement.dir === 'rtl';
    import('/editor/qr.js')
      .then((mod) => mod.mountQr({ rtl, locale: LANG }))
      .catch(() => { view.innerHTML = `<p class="text-vermillon font-bold p-6">${S.ed.error}</p>`; });
    return;
  }
  // Calculatrices (100 % navigateur, widget INLINE) : kind = 'calc:<id>' (ex. 'calc:percent').
  if (kind.indexOf('calc:') === 0) {
    if (!document.getElementById('calc-css')) {
      const l = document.createElement('link'); l.id = 'calc-css'; l.rel = 'stylesheet'; l.href = '/calc/calc.css'; document.head.appendChild(l);
    }
    const rtl = document.documentElement.dir === 'rtl';
    import('/calc/calc.js')
      .then((mod) => mod.mountCalc(view, kind.slice(5), { rtl, locale: LANG }))
      .catch(() => { view.innerHTML = `<p class="text-vermillon font-bold p-6">${S.ed.error}</p>`; });
    return;
  }
  // Générateurs de documents (formulaire → PDF, 100 % navigateur, widget INLINE) : kind = 'doc:<id>' (ex. 'doc:quittance').
  if (kind.indexOf('doc:') === 0) {
    if (!document.getElementById('docgen-css')) {
      const l = document.createElement('link'); l.id = 'docgen-css'; l.rel = 'stylesheet'; l.href = '/docgen/docgen.css'; document.head.appendChild(l);
    }
    const rtl = document.documentElement.dir === 'rtl';
    import('/docgen/docgen.js')
      .then((mod) => mod.mountDoc(view, kind.slice(4), { rtl, locale: LANG }))
      .catch(() => { view.innerHTML = `<p class="text-vermillon font-bold p-6">${S.ed.error}</p>`; });
    return;
  }
  // Compositeur de GIF animé : éditeur MULTI-FICHIERS. La zone de dépôt accepte
  // plusieurs images ; on collecte TOUS les fichiers choisis/déposés en un tableau
  // et on appelle mountGif(filesArray, …) (les autres éditeurs prennent un seul fichier).
  if (kind === 'gif') {
    view.innerHTML = `
      <div id="ed-import" class="dropzone rounded-none p-10 text-center cursor-pointer">
        <input id="ed-file" type="file" class="hidden" accept="image/*" multiple />
        <p class="font-display text-xl font-black text-ink">${S.importTitle}</p>
        <p class="text-sm text-ink-soft mt-2">${S.importDesc}</p>
        <span class="btn-stamp rounded-none px-6 py-2.5 mt-5 inline-block font-display font-bold">${S.importBtn}</span>
      </div>
      <p class="mt-3 text-xs text-ink-faint">${S.privacy}</p>`;
    const zone = view.querySelector('#ed-import');
    const input = view.querySelector('#ed-file');
    const isImg = (f) => f && (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name || ''));
    const openGif = async (list) => {
      const arr = Array.from(list || []).filter(isImg);
      if (!arr.length) return;
      zone.innerHTML = `<p class="font-display font-bold text-ink">${S.opening}</p>`;
      if (!document.getElementById('ed-css')) {
        const l = document.createElement('link'); l.id = 'ed-css'; l.rel = 'stylesheet'; l.href = '/editor/editor.css'; document.head.appendChild(l);
      }
      try {
        const rtl = document.documentElement.dir === 'rtl';
        mountEditorEntry(view, kind); // restaure la zone d'import (réapparaît à la fermeture)
        const mod = await import('/editor/gif.js');
        await mod.mountGif(arr, { rtl, locale: LANG });
      } catch (e) {
        view.innerHTML = `<p class="text-vermillon font-bold p-6">${S.ed.error}</p>`;
      }
    };
    zone.onclick = () => input.click();
    input.onchange = () => openGif(input.files);
    ['dragover', 'dragenter'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.style.background = 'rgba(27,58,143,.06)'; }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.style.background = ''; }));
    zone.addEventListener('drop', (e) => openGif(e.dataTransfer.files));
    return;
  }
  // Comparateur de deux PDF : éditeur à DEUX fichiers. On affiche DEUX zones de dépôt
  // étiquetées (A = original, B = modifié) avec leur propre <input>. Dès que les deux PDF
  // sont fournis, on importe /editor/compare.js et on appelle mountCompare(fileA, fileB, …).
  if (kind === 'compare') {
    const C = (CMP_ENTRY_STR[LANG] || CMP_ENTRY_STR.en);
    const dropHtml = (slot, badge, label) => `
      <div class="cmp-drop dropzone rounded-none p-8 text-center cursor-pointer" data-slot="${slot}">
        <input type="file" class="hidden cmp-input" data-slot="${slot}" accept="application/pdf,.pdf" />
        <span class="cmp-drop-badge">${badge}</span>
        <p class="font-display text-lg font-black text-ink mt-2">${label}</p>
        <p class="cmp-drop-name text-sm text-ink-soft mt-2">${C.choose}</p>
      </div>`;
    view.innerHTML = `
      <div class="cmp-entry grid gap-4 md:grid-cols-2">
        ${dropHtml('a', 'A', C.labelA)}
        ${dropHtml('b', 'B', C.labelB)}
      </div>
      <p class="cmp-entry-status mt-4 text-sm text-ink-soft">${C.hint}</p>
      <p class="mt-3 text-xs text-ink-faint">${S.privacy}</p>`;
    const status = view.querySelector('.cmp-entry-status');
    const picked = { a: null, b: null };
    const isPdf = (f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
    let launched = false;
    const launch = async () => {
      if (launched || !picked.a || !picked.b) return;
      launched = true;
      status.textContent = C.opening;
      if (!document.getElementById('ed-css')) {
        const l = document.createElement('link'); l.id = 'ed-css'; l.rel = 'stylesheet'; l.href = '/editor/editor.css'; document.head.appendChild(l);
      }
      try {
        const rtl = document.documentElement.dir === 'rtl';
        mountEditorEntry(view, kind); // restaure les zones d'import (réapparaissent à la fermeture)
        const mod = await import('/editor/compare.js');
        await mod.mountCompare(picked.a, picked.b, { rtl, locale: LANG });
      } catch (e) {
        view.innerHTML = `<p class="text-vermillon font-bold p-6">${S.ed.error}</p>`;
      }
    };
    const setFile = (slot, file) => {
      if (!isPdf(file)) return;
      picked[slot] = file;
      const zone = view.querySelector(`.cmp-drop[data-slot="${slot}"]`);
      if (zone) { zone.classList.add('cmp-drop-filled'); const nm = zone.querySelector('.cmp-drop-name'); if (nm) nm.textContent = file.name || 'PDF'; }
      if (picked.a && picked.b) launch();
    };
    view.querySelectorAll('.cmp-drop').forEach((zone) => {
      const slot = zone.dataset.slot;
      const input = zone.querySelector('.cmp-input');
      zone.onclick = () => input.click();
      input.onchange = () => setFile(slot, input.files[0]);
      ['dragover', 'dragenter'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.style.background = 'rgba(27,58,143,.06)'; }));
      ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.style.background = ''; }));
      zone.addEventListener('drop', (e) => setFile(slot, e.dataTransfer.files && e.dataTransfer.files[0]));
    });
    return;
  }
  const isPages = kind === 'pages';
  const isSign = kind === 'sign';
  const isRedact = kind === 'redact';
  const isCrop = kind === 'crop';
  const isFill = kind === 'fill';
  const isOverlay = !!kind && kind.indexOf('ov:') === 0;
  const isImage = !!kind && (kind === 'img' || kind.indexOf('img:') === 0);
  const pm = PM_STR[LANG] || PM_STR.en;
  view.innerHTML = `
    <div id="ed-import" class="dropzone rounded-none p-10 text-center cursor-pointer">
      <input id="ed-file" type="file" class="hidden" accept="${isImage ? 'image/*' : 'application/pdf,.pdf'}" />
      <p class="font-display text-xl font-black text-ink">${isPages ? pm.entryTitle : S.importTitle}</p>
      <p class="text-sm text-ink-soft mt-2">${S.importDesc}</p>
      <span class="btn-stamp rounded-none px-6 py-2.5 mt-5 inline-block font-display font-bold">${S.importBtn}</span>
    </div>
    <p class="mt-3 text-xs text-ink-faint">${S.privacy}</p>`;
  const zone = view.querySelector('#ed-import');
  const input = view.querySelector('#ed-file');
  const open = async (file) => {
    if (!file) return;
    if (isImage ? (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) : (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name))) return;
    zone.innerHTML = `<p class="font-display font-bold text-ink">${S.opening}</p>`;
    if (!document.getElementById('ed-css')) {
      const l = document.createElement('link'); l.id = 'ed-css'; l.rel = 'stylesheet'; l.href = '/editor/editor.css'; document.head.appendChild(l);
    }
    try {
      const rtl = document.documentElement.dir === 'rtl';
      mountEditorEntry(view, kind); // restaure la zone d'import (réapparaît à la fermeture)
      if (isPages) { const mod = await import('/editor/pages.js'); await mod.mountPages(file, { strings: pm, rtl }); }
      else if (isFill) { const mod = await import('/editor/form.js'); await mod.mountForm(file, { rtl, locale: LANG }); }
      else if (isOverlay) { const mod = await import('/editor/overlay.js'); await mod.mountOverlay(file, { kind: kind.slice(3), rtl, locale: LANG }); }
      else if (isImage) { const mod = await import('/editor/image.js'); await mod.mountImageEditor(file, { rtl, locale: LANG, tool: kind.indexOf(':') >= 0 ? kind.split(':')[1] : undefined }); }
      else { const mod = await import('/editor/editor.js'); await mod.mountEditor(file, { strings: S.ed, rtl, locale: LANG, openSign: isSign, tool: isRedact ? 'redact' : isCrop ? 'crop' : undefined, suffix: isRedact ? 'caviarde' : isCrop ? 'rogne' : isSign ? 'signe' : 'modifie' }); }
    } catch (e) {
      view.innerHTML = `<p class="text-vermillon font-bold p-6">${isPages ? pm.error : S.ed.error}</p>`;
    }
  };
  zone.onclick = () => input.click();
  input.onchange = () => open(input.files[0]);
  ['dragover', 'dragenter'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.style.background = 'rgba(27,58,143,.06)'; }));
  ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.style.background = ''; }));
  zone.addEventListener('drop', (e) => open(e.dataTransfer.files && e.dataTransfer.files[0]));
}

// ---------- Montage ----------
const view = document.getElementById('view');
if (view && view.dataset.tool) {
  const _kind = EDITOR_TOOLS[view.dataset.tool];
  if (_kind) mountEditorEntry(view, _kind);
  else {
    const tool = byId(view.dataset.tool);
    if (tool) renderToolWidget(view, tool);
  }
}

// ---------- Récemment utilisés (mémorisé dans le navigateur, aucun serveur) ----------
const RECENT_KEY = 'plp_recent';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') || []; } catch (_) { return []; } };
const escHtml = (s) => String(s).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
// Sur une page outil : on enregistre la visite (nom, chemin, couleur de catégorie).
if (view && view.dataset.tool && view.dataset.name) {
  const item = { n: view.dataset.name, p: location.pathname, c: view.dataset.hex || '#17130e' };
  try {
    const list = readRecent().filter((x) => x && x.p !== item.p);
    list.unshift(item);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
  } catch (_) {}
}
// Sur l'accueil : on remplit la rangée « Récemment utilisés » (masquée si vide).
const recentEl = document.getElementById('recent-tools');
if (recentEl) {
  const list = readRecent().slice(0, 8);
  const grid = recentEl.querySelector('[data-recent-grid]');
  if (list.length && grid) {
    grid.innerHTML = list.map((it) =>
      '<a href="' + encodeURI(it.p) + '" class="tool-card group flex items-center gap-3 p-4" style="--shadow:' + it.c + '">'
      + '<span class="inline-block h-3 w-3 shrink-0" style="background:' + it.c + '"></span>'
      + '<span class="font-display font-bold leading-tight text-ink">' + escHtml(it.n) + '</span></a>'
    ).join('');
    recentEl.hidden = false;
  }
}

// ---------- « Signaler un problème » : bouton + modale sur chaque page outil ----------
const REP_STR = {
  fr: { btn: 'Signaler un problème', title: 'Signaler un problème', sub: 'Un souci avec cet outil ? Dites-nous tout (facultatif).', ph: 'Expliquez en détail (facultatif)…', send: 'Envoyer', cancel: 'Annuler', thanks: 'Merci ! Votre signalement a bien été envoyé.', err: 'Envoi impossible. Réessayez plus tard.' },
  en: { btn: 'Report a problem', title: 'Report a problem', sub: 'Something wrong with this tool? Tell us (optional).', ph: 'Explain in detail (optional)…', send: 'Send', cancel: 'Cancel', thanks: 'Thanks! Your report has been sent.', err: 'Could not send. Please try again later.' },
  es: { btn: 'Reportar un problema', title: 'Reportar un problema', sub: '¿Algún problema con esta herramienta? Cuéntanos (opcional).', ph: 'Explica en detalle (opcional)…', send: 'Enviar', cancel: 'Cancelar', thanks: '¡Gracias! Tu reporte se ha enviado.', err: 'No se pudo enviar. Inténtalo más tarde.' },
  ar: { btn: 'الإبلاغ عن مشكلة', title: 'الإبلاغ عن مشكلة', sub: 'هل من مشكلة في هذه الأداة؟ أخبرنا (اختياري).', ph: 'اشرح بالتفصيل (اختياري)…', send: 'إرسال', cancel: 'إلغاء', thanks: 'شكرًا! تم إرسال بلاغك.', err: 'تعذّر الإرسال. حاول لاحقًا.' },
  zh: { btn: '报告问题', title: '报告问题', sub: '这个工具有问题？告诉我们（可选）。', ph: '详细说明（可选）…', send: '发送', cancel: '取消', thanks: '谢谢！您的反馈已发送。', err: '发送失败，请稍后再试。' },
  tr: { btn: 'Sorun bildir', title: 'Sorun bildir', sub: 'Bu araçta bir sorun mu var? Bize anlatın (isteğe bağlı).', ph: 'Ayrıntılı açıklayın (isteğe bağlı)…', send: 'Gönder', cancel: 'İptal', thanks: 'Teşekkürler! Bildiriminiz gönderildi.', err: 'Gönderilemedi. Lütfen sonra tekrar deneyin.' },
};
if (view && view.dataset.tool) {
  const S = REP_STR[LANG] || REP_STR.fr;
  const rtl = document.documentElement.dir === 'rtl';
  const wrap = document.createElement('div');
  wrap.style.cssText = 'margin-top:30px';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = S.btn;
  btn.style.cssText = 'font:inherit;font-size:13.5px;color:#7a6f5e;background:transparent;border:1px solid #e0d8c8;border-radius:999px;padding:7px 16px;cursor:pointer;transition:border-color .12s,color .12s';
  btn.addEventListener('mouseenter', () => { btn.style.borderColor = '#e0392b'; btn.style.color = '#e0392b'; });
  btn.addEventListener('mouseleave', () => { btn.style.borderColor = '#e0d8c8'; btn.style.color = '#7a6f5e'; });
  btn.addEventListener('click', openReport);
  wrap.appendChild(btn);
  view.parentNode.insertBefore(wrap, view.nextSibling);

  function openReport() {
    const ov = document.createElement('div');
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(23,19,14,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    const card = document.createElement('div');
    if (rtl) card.dir = 'rtl';
    card.style.cssText = 'background:#fbf7ef;color:#17130e;border-radius:14px;max-width:460px;width:100%;padding:22px;box-shadow:0 14px 44px rgba(0,0,0,.32);font:inherit';
    const h = document.createElement('div'); h.textContent = S.title; h.style.cssText = 'font-weight:800;font-size:18px';
    const sub = document.createElement('div'); sub.textContent = S.sub; sub.style.cssText = 'font-size:13.5px;color:#7a6f5e;margin:4px 0 12px';
    const ta = document.createElement('textarea'); ta.placeholder = S.ph; ta.rows = 4; ta.maxLength = 2000;
    ta.style.cssText = 'width:100%;font:inherit;font-size:14px;padding:10px 12px;border:1px solid #e0d8c8;border-radius:10px;background:#fff;color:#17130e;resize:vertical;box-sizing:border-box';
    const rowb = document.createElement('div'); rowb.style.cssText = 'display:flex;gap:10px;justify-content:' + (rtl ? 'flex-start' : 'flex-end') + ';margin-top:14px';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = S.cancel;
    cancel.style.cssText = 'font:inherit;font-size:14px;padding:8px 16px;border:1px solid #e0d8c8;border-radius:999px;background:transparent;color:#7a6f5e;cursor:pointer';
    const send = document.createElement('button'); send.type = 'button'; send.textContent = S.send;
    send.style.cssText = 'font:inherit;font-size:14px;font-weight:700;padding:8px 18px;border:0;border-radius:999px;background:#e0392b;color:#fff;cursor:pointer';
    function onKey(e) { if (e.key === 'Escape') close(); }
    function close() { ov.remove(); document.removeEventListener('keydown', onKey); }
    cancel.addEventListener('click', close);
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey);
    send.addEventListener('click', () => {
      send.disabled = true; send.textContent = '…';
      fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolId: view.dataset.tool, toolName: view.dataset.name || '', message: ta.value.slice(0, 2000), locale: LANG, path: location.pathname }),
      }).then((r) => {
        const ok = r.ok;
        card.innerHTML = '';
        const m = document.createElement('div');
        m.textContent = ok ? S.thanks : S.err;
        m.style.cssText = 'text-align:center;padding:12px 4px;font-weight:600;color:' + (ok ? '#0f6e56' : '#e0392b');
        card.appendChild(m);
        setTimeout(close, ok ? 1500 : 2400);
      }).catch(() => { send.disabled = false; send.textContent = S.send; ta.style.borderColor = '#e0392b'; });
    });
    card.appendChild(h); card.appendChild(sub); card.appendChild(ta);
    rowb.appendChild(cancel); rowb.appendChild(send); card.appendChild(rowb);
    ov.appendChild(card); document.body.appendChild(ov);
    ta.focus();
  }
}

/* ═══ RECHERCHE — début du bloc pur ═══════════════════════════════════════════
   Tout ce qui est entre ces deux bornes ne touche NI au DOM NI au réseau : ce sont des
   fonctions qui prennent une requête et un index et rendent une liste. Les tests
   (tests/integration/recherche.test.ts) extraient ce bloc du présent fichier et l'exécutent tel
   quel — ils éprouvent donc le code réellement livré, et non une copie qui pourrait
   diverger sans que personne s'en aperçoive. Ne pas déplacer les bornes. */

/* Doit rester identique à `norm` dans src/routes/pages.routes.ts : c'est ce qui fabrique
   l'index. Si les deux divergent, la requête et l'index ne parlent plus la même langue.
   L'apostrophe est supprimée pour que « d'un » et « dun » se rejoignent. */
const _norm = (s) => (s || '').toLowerCase().normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/['’ʼ]/g, '');

const _RE_CJK = /[㐀-䶿一-鿿぀-ヿ]+/g;
const _estCJK = (s) => /[㐀-䶿一-鿿぀-ヿ]/.test(s);

/* Découpe aux FRONTIÈRES D'ÉCRITURE, pas aux espaces. Le chinois n'en met pas :
   « 多个pdf合并成一个 » forme une seule parole pour un découpage naïf, alors qu'elle
   contient trois morceaux — 多个 / pdf / 合并成一个 — dont deux suffisent à retrouver
   l'outil. C'est la règle qui empêche d'améliorer le français en cassant le chinois. */
function _jetons(n) {
  const out = [];
  const brut = n.split(/\s+/);
  for (let i = 0; i < brut.length; i += 1) {
    const mot = brut[i];
    if (!mot) continue;
    const morceaux = [];
    let dernier = 0;
    let m;
    _RE_CJK.lastIndex = 0;
    while ((m = _RE_CJK.exec(mot)) !== null) {
      if (m.index > dernier) morceaux.push(mot.slice(dernier, m.index));
      morceaux.push(m[0]);
      dernier = m.index + m[0].length;
    }
    if (dernier < mot.length) morceaux.push(mot.slice(dernier));
    const liste = morceaux.length ? morceaux : [mot];
    for (let j = 0; j < liste.length; j += 1) {
      const t = liste[j].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (t) out.push(t);
    }
  }
  return out;
}

/* Distance d'édition bornée : on abandonne dès qu'on dépasse `max`. Inutile de calculer
   une distance de sept quand on n'en tolère qu'une — et sur 113 outils à chaque frappe,
   ce renoncement précoce est ce qui rend l'ensemble gratuit. */
function _distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prec = [];
  for (let i = 0; i <= b.length; i += 1) prec.push(i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j += 1) {
      const c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prec[j] + 1, cur[j - 1] + 1, prec[j - 1] + c);
      if (cur[j] < mini) mini = cur[j];
    }
    if (mini > max) return max + 1;
    prec = cur;
  }
  return prec[b.length];
}

/* Un jeton est-il présent ? Rend 1 si exact, 0.55 à une faute près, 0 sinon.
   Une seule faute est tolérée en deçà de neuf lettres. Mesuré : à deux fautes, « envoyer »
   rejoint « encoder » et la recherche propose un encodeur base64 à qui veut envoyer un
   courriel. Une faute suffit à rattraper « compreser », « fusioner », « quitance ».
   Le chinois est exclu de cette tolérance : y changer un idéogramme change le sens. */
function _present(jeton, k, motsK, tolerer) {
  if (k.indexOf(jeton) !== -1) return 1;
  if (!tolerer) return 0;
  if (_estCJK(jeton)) {
    /* Suite chinoise introuvable telle quelle : on la juge sur ses bigrammes, qui sont
       l'unité lexicale réelle du chinois. 合并成一个 donne 合并 / 并成 / 成一 / 一个, et
       合并 (« fusionner ») est indexé. */
    if (jeton.length < 3) return 0;
    let vus = 0;
    const total = jeton.length - 1;
    for (let i = 0; i < total; i += 1) if (k.indexOf(jeton.slice(i, i + 2)) !== -1) vus += 1;
    const part = vus / total;
    /* Seuil abaissé de 0,67 à 0,5 en même temps que le vocabulaire s'est enrichi. Les deux
       réglages vont ensemble : sur un index pauvre, accepter la moitié des bigrammes faisait
       dire n'importe quoi (« 把pdf翻译成中文 », traduire un PDF, ramenait un convertisseur
       PowerPoint) ; sur un index riche, les bigrammes retombent sur de vrais mots indexés.
       Mesuré sur le corpus de test, index enrichi :
           0,67 -> chinois 59 %, global 82 %, 2 propositions indues sur 24
           0,50 -> chinois 71 %, global 84 %, 3           <- retenu
           0,34 -> chinois 72 %, global 85 %, 4
       Douze points pour la langue la plus mal servie contre une proposition indue : le
       chinois était à 47 % avant l'enrichissement, il fallait lui rendre du terrain. */
    return part >= 0.5 ? 0.7 * part : 0;
  }
  if (jeton.length < 4) return 0;
  const max = jeton.length >= 9 ? 2 : 1;
  for (let i = 0; i < motsK.length; i += 1) {
    const m = motsK[i];
    if (Math.abs(m.length - jeton.length) > max) continue;
    if (_distance(jeton, m, max) <= max) return 0.55;
  }
  return 0;
}

/* Cherche dans `index` (objets portant au moins `k`). Rend { mode, resultats }.
   `mode` vaut 'exact' quand chaque jeton a été retrouvé, 'approx' quand on a repêché sur
   une couverture partielle, 'vide' sinon. La distinction n'est pas cosmétique : l'écran
   annonce les résultats approchés pour ce qu'ils sont, au lieu de les faire passer pour
   des réponses. */
function rechercherOutils(requete, index, motsLiaison, max) {
  const vide = { mode: 'vide', resultats: [] };
  const n = _norm(String(requete == null ? '' : requete).trim());
  if (!n) return vide;
  const liaisons = motsLiaison || {};
  const tous = _jetons(n);
  const jetons = [];
  for (let i = 0; i < tous.length; i += 1) if (!liaisons[tous[i]]) jetons.push(tous[i]);
  /* Une requête faite QUE de mots de liaison ne dit rien : on n'invente pas de réponse. */
  if (!jetons.length) return vide;
  const plafond = max > 0 ? max : 10;

  const passer = (strict, tolerer) => {
    const out = [];
    for (let i = 0; i < index.length; i += 1) {
      const it = index[i];
      const k = it.k || '';
      if (it._mk === undefined) { it._mk = k.split(/\s+/); it._n = _norm(it.n || ''); }
      const motsK = it._mk;
      const nom = it._n;
      let trouves = 0;
      let dansNom = 0;
      let manque = false;
      for (let j = 0; j < jetons.length; j += 1) {
        const p = _present(jetons[j], k, motsK, tolerer);
        if (p > 0) { trouves += p; if (nom.indexOf(jetons[j]) !== -1) dansNom += 1; }
        else manque = true;
      }
      if (strict && manque) continue;
      const couverture = trouves / jetons.length;
      /* Repêchage : il faut une somme de correspondances d'au moins 2 — un jeton exact vaut
         1, un jeton rattrapé à une faute près 0,55, si bien que trois correspondances
         approximatives (1,65) ne suffisent pas — ET 70 % de couverture.
         Le seuil valait 60 % tant que l'index était pauvre. L'enrichissement du vocabulaire
         l'a triplé, et une couverture partielle est devenue bien plus facile à atteindre :
         il a donc fallu le resserrer. Mesuré sur le corpus de test, en ne comptant
         que les demandes AUXQUELLES LE SITE NE SAIT PAS RÉPONDRE :
             60 % -> 86 % de réussite, 7 demandes sur 24 reçoivent quand même une proposition
             70 % -> 84 % de réussite, 3                                        <- retenu
             80 % -> 75 % de réussite, 0
         Deux points de rappel contre quatre fausses propositions en moins : le marché est
         bon, parce qu'une recherche qui invente une réponse coûte plus cher qu'une qui se tait. */
      if (!strict && (trouves < 2 || couverture < 0.7)) continue;
      let sc = couverture * 100 + dansNom * 40;
      if (strict) {
        if (nom === n) sc += 1000;
        else if (nom.indexOf(n) === 0) sc += 400;
        else if (nom.indexOf(n) !== -1) sc += 250;
        if (k.indexOf(n) !== -1) sc += 120;
      }
      sc -= Math.min(nom.length, 60) * 0.3;
      out.push({ it: it, s: sc });
    }
    out.sort((a, b) => b.s - a.s);
    const r = [];
    for (let i = 0; i < out.length && i < plafond; i += 1) r.push(out[i].it);
    return r;
  };

  /* Trois paliers, du moins cher au plus cher.
     La distance d'édition est ce qui coûte : elle compare chaque jeton à chaque mot de chaque
     outil. Sur un index enrichi — 7 007 mots contre 3 181 avant — la facture était passée de
     2,2 à 6,9 ms pour une requête de cinq mots mal orthographiés — quelques dizaines de
     millisecondes sur un téléphone modeste, à CHAQUE frappe.
     Or une requête bien orthographiée n'a aucun besoin de cette tolérance. On lit donc
     d'abord au pied de la lettre, et l'on n'escalade que si cette lecture ne donne rien :
     le cas courant ne paie plus rien, et seul celui qui se trompe attend. */
  const litteral = passer(true, false);
  if (litteral.length) return { mode: 'exact', resultats: litteral };
  const exacts = passer(true, true);
  if (exacts.length) return { mode: 'exact', resultats: exacts };
  if (jetons.length < 2) return vide;
  const approx = passer(false, true);
  return approx.length ? { mode: 'approx', resultats: approx } : vide;
}

/* ═══ RECHERCHE — fin du bloc pur ════════════════════════════════════════════ */

/** Échappe ce qui part dans innerHTML. L'index vient du serveur, mais on ne le suppose pas. */
function _echapper(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Transforme « a de le » en { a:1, de:1, le:1 } — le serveur pose la liste, pas le script. */
function _liaisonsDe(el) {
  const m = {};
  const src = (el && el.getAttribute('data-liaisons')) || '';
  const mots = src.split(/\s+/);
  for (let i = 0; i < mots.length; i += 1) if (mots[i]) m[_norm(mots[i])] = 1;
  return m;
}

// ---------- Pages catégories / pages avec cartes : filtrage des cartes par recherche ----------
function wireCardFilters(searchEl) {
  const cards = Array.from(document.querySelectorAll('.tool-card[data-search]'));
  const sections = Array.from(document.querySelectorAll('section[data-group]'));
  const buttons = Array.from(document.querySelectorAll('.filter-btn'));
  const noResults = document.getElementById('no-results');
  const featured = document.querySelector('[data-featured]');
  /* Les cartes deviennent un index : la page de catégorie et l'accueil cherchent désormais
     de la même façon. Auparavant la catégorie faisait une sous-chaîne contiguë et l'accueil
     autre chose, donc la même requête ne donnait pas le même résultat selon la page. */
  const index = cards.map((c) => ({ k: c.dataset.search || '', n: '', _el: c }));
  const liaisons = _liaisonsDe(searchEl);
  let filter = 'all';
  let query = '';

  const apply = () => {
    let retenus = null;
    if (query) {
      retenus = [];
      const r = rechercherOutils(query, index, liaisons, index.length);
      for (let i = 0; i < r.resultats.length; i += 1) retenus.push(r.resultats[i]._el);
    }
    let visible = 0;
    cards.forEach((c) => {
      const okGroup = filter === 'all' || c.dataset.group === filter;
      const okSearch = !retenus || retenus.indexOf(c) !== -1;
      const show = okGroup && okSearch;
      c.style.display = show ? '' : 'none';
      if (show) visible += 1;
    });
    sections.forEach((s) => {
      const has = Array.from(s.querySelectorAll('.tool-card[data-search]')).some((c) => c.style.display !== 'none');
      s.style.display = has ? '' : 'none';
    });
    if (noResults) noResults.classList.toggle('hidden', visible !== 0);
    // Bande « outils les plus utilisés » : visible uniquement sur « Tous » + recherche vide.
    if (featured) featured.style.display = (filter === 'all' && !query) ? '' : 'none';
  };

  searchEl.addEventListener('input', () => { query = searchEl.value.trim(); apply(); });
  buttons.forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.filter;
    buttons.forEach((x) => x.classList.toggle('is-active', x === b));
    apply();
    const bar = document.getElementById('tool-filters');
    if (bar) window.scrollTo({ top: bar.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
  }));
}

// ---------- Accueil (vitrine) : recherche live sur l'index JSON ----------
function wireHomeSearch(searchEl, indexEl) {
  let index = [];
  try { index = JSON.parse(indexEl.textContent || '[]'); } catch (_) { index = []; }
  const box = document.getElementById('search-results');
  if (!box) return;
  const MAX = 10;
  // Les mots de liaison sont portes par le CHAMP et non par la liste de resultats : la
  // liste n'existe que sur l'accueil, alors que le filtrage des pages de categorie utilise
  // le meme champ. Les poser sur la liste revenait a priver la categorie de la liste, et
  // « numeroter les pages » y ramenait alors neuf cartes au lieu d'une.
  const liaisons = _liaisonsDe(searchEl);
  /* Les messages vivent dans une region `role="status"` SOEUR de la liste : un paragraphe
     glisse a l'interieur d'un `role="listbox"` sort du modele de contenu ARIA et peut etre
     ignore par un lecteur d'ecran. C'est la meme region qui annonce le nombre de resultats. */
  const msg = document.getElementById('search-msg');
  const txtAucun = (msg && msg.getAttribute('data-aucun')) || '';
  const txtApprox = (msg && msg.getAttribute('data-approx')) || '';
  const txtCompte = (msg && msg.getAttribute('data-compte')) || '';
  const txtCompteUn = (msg && msg.getAttribute('data-compte-un')) || txtCompte;
  const dire = (texte) => {
    if (!msg) return;
    msg.textContent = texte || '';
    msg.hidden = !texte;
  };
  let visibles = [];
  let actif = -1;

  const marquer = () => {
    for (let i = 0; i < visibles.length; i += 1) {
      const a = visibles[i];
      const on = i === actif;
      a.setAttribute('aria-selected', on ? 'true' : 'false');
      a.classList.toggle('bg-vermillon/10', on);
      a.classList.toggle('text-vermillon', on);
    }
    /* aria-activedescendant est ce qui permet à un lecteur d'écran d'annoncer l'option
       courante SANS déplacer le focus hors du champ de saisie. Sans identifiant sur les
       options, l'attribut ne peut désigner personne — c'est précisément ce qui manquait. */
    if (actif >= 0 && visibles[actif]) {
      searchEl.setAttribute('aria-activedescendant', visibles[actif].id);
      if (visibles[actif].scrollIntoView) visibles[actif].scrollIntoView({ block: 'nearest' });
    } else searchEl.removeAttribute('aria-activedescendant');
  };

  const render = () => {
    const q = searchEl.value.trim();
    searchEl.setAttribute('aria-expanded', q ? 'true' : 'false');
    actif = -1;
    visibles = [];
    if (!q) { box.hidden = true; box.innerHTML = ''; dire(''); searchEl.removeAttribute('aria-activedescendant'); return; }
    const r = rechercherOutils(q, index, liaisons, MAX);
    if (!r.resultats.length) {
      box.hidden = true;
      box.innerHTML = '';
      dire(txtAucun);
      searchEl.removeAttribute('aria-activedescendant');
      return;
    }
    /* Un résultat approché est annoncé comme tel. Faire passer « le plus proche » pour
       « ce que vous cherchez » est le genre de petit mensonge qui use la confiance.
       Sinon, on annonce le compte : rien ne le disait jusqu'ici. */
    const n = r.resultats.length;
    dire(r.mode === 'approx'
      ? txtApprox
      : (n === 1 ? txtCompteUn : txtCompte).replace('%n', String(n)));
    let html = '';
    for (let i = 0; i < r.resultats.length; i += 1) {
      const it = r.resultats[i];
      html += '<a id="res-' + i + '" href="' + _echapper(it.p) + '" role="option" aria-selected="false"'
        + ' class="flex items-baseline justify-between gap-3 border-x-[1.5px] border-b-[1.5px] border-line-ink bg-paper px-4 py-3 hover:bg-vermillon/5 hover:text-vermillon'
        + (i === 0 ? ' border-t-[1.5px]' : '') + '">'
        + '<span class="font-display font-bold text-ink">' + _echapper(it.n) + '</span>'
        + '<span class="shrink-0 text-xs uppercase tracking-[0.12em] text-ink-faint">' + _echapper(it.g) + '</span>'
        + '</a>';
    }
    box.innerHTML = html;
    visibles = Array.prototype.slice.call(box.querySelectorAll('a[role="option"]'));
    box.hidden = false;
    /* La liste vient d'être reconstruite et plus rien n'est sélectionné : l'attribut doit
       partir AUSSI sur ce chemin. Sans cela, taper une lettre de plus après quatre flèches
       laissait `aria-activedescendant="res-3"` sur un champ dont la nouvelle liste peut
       n'avoir que deux entrées — l'attribut désignait alors un identifiant inexistant. */
    searchEl.removeAttribute('aria-activedescendant');
  };

  searchEl.addEventListener('input', render);
  searchEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      /* Premier Échap : on ferme la liste. Second : on vide le champ. Vider d'un coup fait
         perdre une saisie longue à qui voulait seulement masquer les propositions. */
      if (!box.hidden) { box.hidden = true; dire(''); actif = -1; marquer(); searchEl.setAttribute('aria-expanded', 'false'); }
      else { searchEl.value = ''; render(); }
      return;
    }
    if (!visibles.length || box.hidden) return;
    /* Début et Fin ne sont PAS interceptés : dans ce motif, elles appartiennent à la zone de
       saisie, et les confisquer empêcherait de revenir au début d'une requête longue. */
    if (e.key === 'ArrowDown') { e.preventDefault(); actif = (actif + 1) % visibles.length; marquer(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); actif = (actif <= 0 ? visibles.length : actif) - 1; marquer(); }
    else if (e.key === 'Enter') {
      /* Entrée sans sélection ouvre le premier résultat : c'est ce que tout le monde fait
         après avoir tapé, et le champ n'appartient à aucun formulaire — la touche ne
         faisait donc strictement rien. */
      const cible = visibles[actif >= 0 ? actif : 0];
      if (cible) { e.preventDefault(); window.location.href = cible.getAttribute('href'); }
    }
  });
  /* Le clic sur un résultat doit passer avant la fermeture : d'où le délai. `aria-expanded`
     suit la liste — le laisser à « true » sur une liste masquée est un mensonge fait au
     lecteur d'écran. */
  searchEl.addEventListener('blur', () => {
    setTimeout(() => {
      box.hidden = true;
      searchEl.setAttribute('aria-expanded', 'false');
      searchEl.removeAttribute('aria-activedescendant');
    }, 150);
  });
  searchEl.addEventListener('focus', () => { if (searchEl.value.trim()) render(); });
}

const homeSearch = document.getElementById('tool-search');
if (homeSearch) {
  const toolIndex = document.getElementById('tool-index');
  if (toolIndex) wireHomeSearch(homeSearch, toolIndex); // accueil vitrine
  else wireCardFilters(homeSearch); // pages catégories / pages avec cartes
}

// ---------- Accueil : pop-ups des causes (solidarité) ----------
function wireCauseModals() {
  // Piège de focus minimal (copie inline ; app.js est un script classique, sans import).
  const FOCUS_SEL = 'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])';
  let trigger = null, box = null, onTab = null;
  const closeAll = () => {
    document.querySelectorAll('.cause-modal:not([hidden])').forEach((m) => { m.hidden = true; });
    document.body.style.overflow = '';
    if (box && onTab) box.removeEventListener('keydown', onTab);
    box = null; onTab = null;
    if (trigger && typeof trigger.focus === 'function') trigger.focus();
    trigger = null;
  };
  document.querySelectorAll('.btn-infos').forEach((btn) => btn.addEventListener('click', () => {
    const m = document.getElementById('modal-' + btn.dataset.cause);
    if (!m) return;
    m.hidden = false; document.body.style.overflow = 'hidden';
    trigger = btn;
    box = m.querySelector('.cause-modal-box');
    if (box) {
      const closeBtn = box.querySelector('.cause-modal-close');
      if (closeBtn) closeBtn.focus();
      onTab = (e) => {
        if (e.key !== 'Tab') return;
        const items = Array.prototype.filter.call(box.querySelectorAll(FOCUS_SEL), (el) => !el.disabled && !el.hasAttribute('hidden') && el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
      box.addEventListener('keydown', onTab);
    }
  }));
  document.querySelectorAll('.cause-modal [data-close]').forEach((c) => c.addEventListener('click', closeAll));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
}
if (document.querySelector('.btn-infos')) wireCauseModals();

// ---------- Tracking « dons » (beacon anonyme → dashboard admin) ----------
function wireTracking() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-track]');
    if (!a) return;
    try {
      navigator.sendBeacon('/api/track?kind=' + encodeURIComponent(a.getAttribute('data-track')) + '&cause=' + encodeURIComponent(a.getAttribute('data-cause') || '_'));
    } catch (_) {}
  }, true);
}
wireTracking();
