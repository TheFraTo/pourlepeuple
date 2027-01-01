# PourLePeuple

[![Tests](https://github.com/TheFraTo/pourlepeuple/actions/workflows/tests.yml/badge.svg)](https://github.com/TheFraTo/pourlepeuple/actions/workflows/tests.yml)

[English](README.md) · **Français**

Des outils de fichiers gratuits, privés, que vous pouvez héberger vous-même : 113 outils pour les PDF, les images, les documents, l'audio et les QR codes, en six langues.

À essayer : **<https://pourlepeuple.fr>**

- **Ni compte, ni publicité, ni traceur tiers.**
- **Les fichiers ne restent pas.** Un résultat est supprimé dès qu'il a été téléchargé, et une purge automatique ne laisse rien plus de 30 minutes.
- **Certains outils n'envoient rien** : la fusion de PDF, la création de QR codes, les calculatrices et les modèles de documents tournent dans le navigateur. La fusion passe par le serveur quand le navigateur n'y arrive pas.
- **Six langues** : français, anglais, espagnol, arabe (de droite à gauche), chinois et turc.

| Catégorie | Outils |
|---|---|
| PDF : modifier, signer, compresser, protéger, OCR, convertir… | 39 |
| Images : compresser, convertir, recadrer, détourer… | 41 |
| Textes et documents : Markdown, Excel, CSV, JSON… | 11 |
| Confidentialité : métadonnées, empreintes, caviardage… | 6 |
| Calculatrices | 6 |
| Modèles : facture, CV, quittance de loyer… | 4 |
| Audio | 3 |
| QR codes et codes-barres | 3 |

## Le lancer

Il faut [Node.js](https://nodejs.org) 22 ou plus récent, et Git. Les commandes sont les mêmes sous Windows, macOS et Linux :

```bash
git clone https://github.com/TheFraTo/pourlepeuple.git
cd pourlepeuple
npm ci
npm run dev:all
```

Ouvrez ensuite <http://localhost:3000>. Aucun fichier `.env` n'est nécessaire pour démarrer ; tous les réglages sont décrits dans [.env.example](.env.example).

Sous Linux, lancez `export npm_config_onnxruntime_node_install_cuda=skip` avant `npm ci` : cela évite environ 450 Mo de bibliothèques pour carte graphique, dont le site ne se sert pas.

### Programmes facultatifs

La plupart des outils marchent avec Node.js seul. Un outil dont le programme manque répond « indisponible » ; tout le reste continue de marcher.

| Programme | Sert à |
|---|---|
| Ghostscript | compresser, réparer, PDF/A, comparer, PDF en images ou en PowerPoint, extraire le texte, OCR |
| LibreOffice | Office en PDF, PDF en Word ou en PowerPoint, Markdown en PDF |
| qpdf | protéger et déverrouiller un PDF |
| Tesseract | OCR |
| Pandoc | convertir du Markdown et des documents |
| FFmpeg | audio |
| dcraw | photos RAW |
| Chromium | page web en PDF ou en image : `npx playwright install chromium` |

```bash
# Debian / Ubuntu
sudo apt install ghostscript qpdf libreoffice tesseract-ocr tesseract-ocr-fra pandoc ffmpeg dcraw

# macOS
brew install ghostscript qpdf tesseract tesseract-lang pandoc ffmpeg dcraw && brew install --cask libreoffice
```

Sous Windows, utilisez l'installateur de chaque programme. LibreOffice et Ghostscript sont trouvés dans leur dossier habituel ; pour les autres, ajoutez-les au `PATH` ou donnez le chemin complet dans `.env`.

## Héberger le vôtre

```bash
npm ci
npm run build
npm start
```

- [deploy/](deploy) contient des exemples pour Nginx et systemd, et [ecosystem.config.cjs](ecosystem.config.cjs) un exemple pour PM2.
- Dans `.env`, mettez `NODE_ENV=production`. Sinon, les visiteurs voient le détail des erreurs internes.
- Hébergez-le sous Linux avec `bubblewrap` installé (`sudo apt install bubblewrap`). Ubuntu 23.10 et suivants peuvent le bloquer : si le site affiche « Isolation incomplète » au démarrage, autorisez `bwrap` dans AppArmor. Pandoc ne voit alors ni vos fichiers ni votre réseau. LibreOffice n'a pas de réseau et ne voit ni `/home`, `/root`, `/var`, `/srv`, `/mnt`, `/media`, `/run`, `/tmp`, ni le dossier du site. Les autres programmes (Ghostscript, FFmpeg, Tesseract, qpdf, dcraw) ne sont pas isolés : faites tourner le site sous son propre utilisateur, sur une machine qui ne contient rien d'autre de sensible. Au démarrage, le site dit quelle protection manque.
- Le site envoie un en-tête HSTS qui impose HTTPS à votre domaine **et à ses sous-domaines** pendant un an (`src/plugins/security.ts`). Vérifiez d'abord que cela vous convient.
- Remplissez les réglages `SITE_*` : les pages légales disent qui tient le site, comment écrire et qui l'héberge. **Relisez ces pages avant d'ouvrir** : elles ont été écrites pour pourlepeuple.fr, et disent par exemple que le site est hébergé en France.
- L'adresse `https://pourlepeuple.fr` est encore écrite dans le code (`src/app.ts`, `src/routes/pages.routes.ts`). Remplacez-la par votre domaine.
- La page de statistiques `/admin` reste fermée tant que vous n'avez pas lancé `npm run admin:set`.

## L'utiliser depuis un assistant IA

[pourlepeuple-mcp](https://github.com/TheFraTo/pourlepeuple-mcp) donne à des assistants comme Claude ou Codex 15 outils pour les PDF, les images et les QR codes. Il tourne sur votre ordinateur, sans compte, et n'ouvre que les dossiers que vous autorisez. Pour l'ajouter à Claude Code :

```bash
claude mcp add pourlepeuple -- npx -y pourlepeuple-mcp ~/Documents/fichiers
```

## Contribuer

Les nouvelles personnes sont les bienvenues, y compris pour les traductions, les tests et la documentation. Commencez par [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md). Pour signaler un problème de sécurité, voyez [SECURITY.md](SECURITY.md).

## Licence

[AGPL-3.0-or-later](LICENSE). Vous pouvez l'utiliser, le modifier et l'héberger. Si vous proposez une version modifiée en ligne, vous devez en offrir le code source aux personnes qui l'utilisent : réglez `SITE_SOURCE_URL`, et le pied de page y renvoie.

Les polices et bibliothèques incluses dans ce dépôt gardent leur propre licence : voir [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
