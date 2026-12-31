# Contribuer

[English](CONTRIBUTING.md) · **Français**

Merci de votre aide. Vous pouvez écrire vos tickets et vos pull requests en français ou en anglais.

## Choisir une tâche

- Les tickets marqués `good first issue` sont courts et indépendants.
- Laissez un commentaire sur le ticket avant de commencer, pour que deux personnes ne fassent pas le même travail.
- Pour un nouvel outil ou un gros changement, ouvrez d'abord un ticket. Pour une faute de frappe ou un bug évident, envoyez directement la pull request.

Il n'est pas nécessaire de coder : relire une traduction dans votre langue est l'une des aides les plus utiles.

## S'installer

Installez et lancez le site comme l'explique le [README](README.fr.md#le-lancer). Vérifiez ensuite que tout passe avant de modifier quoi que ce soit :

```bash
npm run typecheck
npm test
```

Les tests qui ont besoin de Ghostscript, LibreOffice ou qpdf sont ignorés quand le programme manque. GitHub les lance tous sur votre pull request.

## Se repérer

| Dossier | Contenu |
|---|---|
| `src/config/tools.ts` | la liste des outils, avec leurs textes français |
| `src/config/i18n.ts` | les mêmes textes en anglais, espagnol, arabe, chinois et turc |
| `src/routes/`, `src/controllers/`, `src/services/` | une requête passe par ces trois dossiers, dans cet ordre |
| `src/routes/pages.routes.ts` | le HTML de toutes les pages |
| `public/app.js` | l'interface des outils dans le navigateur, sans framework |
| `public/editor/`, `public/calc/`, `public/docgen/` | éditeurs visuels, calculatrices, modèles |
| `tests/` | `unit` pour une fonction, `integration` pour une vraie requête |

Les commentaires du code sont en français, car le projet a commencé ainsi. L'anglais convient aussi.

### Corriger une traduction

Les textes des pages sont dans `src/config/i18n.ts`, les boutons et options dans `public/app.js` et `public/editor/`. **Ne changez pas un `slug`** : c'est l'adresse d'une page, et les liens vers elle casseraient.

### Ajouter un outil

Suivez un outil simple qui existe, par exemple `pdf-reverse` :

1. le traitement, dans `src/services/` ;
2. sa fonction d'entrée dans `src/controllers/` et son adresse dans `src/routes/` ;
3. son formulaire dans `public/app.js` ;
4. sa page française dans `src/config/tools.ts`, et les cinq traductions dans `src/config/i18n.ts` ;
5. son icône dans `src/routes/pages.routes.ts`, ses mots de recherche dans `src/config/recherche-synonymes.ts` et ses outils voisins dans `src/config/tools-lies.ts` ;
6. un test qui envoie un vrai fichier et vérifie le résultat.

Si un outil peut tourner dans le navigateur, préférez cette voie : le fichier ne quitte pas l'appareil. S'il tourne sur le serveur, entourez le travail lourd de `runHeavy` (`src/utils/concurrency.ts`), sinon quelques gros fichiers suffisent à épuiser la mémoire.

Un outil qui ouvre un PDF reçu avec pdf-lib doit aussi être déclaré dans `src/services/pdf/apart.ts`. Quelques octets peuvent décrire des milliards de pages : ces fichiers ne sont donc ouverts que dans un processus à part, aux ressources limitées. Un test échoue si vous l'oubliez.

## Envoyer votre changement

1. Faites un fork du dépôt et créez une branche.
2. Un seul changement par pull request.
3. Ajoutez un test quand vous corrigez un bug ou changez un comportement. Il doit échouer sans votre changement.
4. Lancez `npm run typecheck`, `npm test` et `npm run build`.
5. Ouvrez la pull request et dites ce qui change pour la personne qui utilise le site.

N'ajoutez jamais un fichier personnel, un mot de passe ou une clé, même en exemple. Fabriquez les fichiers de test dans le code, comme dans `tests/fixtures/build-pdf.ts`.

Votre contribution est publiée sous la licence du projet, [AGPL-3.0-or-later](LICENSE). Merci de suivre le [code de conduite](CODE_OF_CONDUCT.md).
