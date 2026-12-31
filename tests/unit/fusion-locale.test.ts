import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';

/**
 * LA FUSION SANS SERVEUR.
 *
 * Sur une connexion lente, envoyer quelques mégaoctets prend plusieurs minutes. Or fusionner des
 * PDF, c'est recopier des pages, et le navigateur en est capable : autant ne rien envoyer.
 *
 * CE QUE CE TEST ÉPROUVE, ET COMMENT.
 *
 * Le bloc « TRAITEMENT LOCAL » est extrait de `public/app.js` — le fichier réellement livré —
 * puis exécuté ici. Recopier l'algorithme dans le test ne prouverait que la justesse de la
 * copie.
 *
 * Une seule chose est réécrite : le spécificateur `/vendor/pdf-lib/…`, que seul un serveur web
 * sait résoudre, devient le chemin de la même bibliothèque dans `node_modules`. Les deux
 * fichiers sont comparés au bit près par le dernier test, faute de quoi cette substitution
 * ferait tourner l'épreuve sur un autre code que la production.
 *
 * Ce qui compte le plus n'est pas que la fusion marche, mais que `possible()` reste STRICT :
 * c'est lui qui décide de contourner le serveur. Une condition trop large produirait un
 * résultat faux sur l'appareil du visiteur, sans que personne ne le voie passer.
 */

const BORNE_DEBUT = '/* ═══ TRAITEMENT LOCAL — début';
const BORNE_FIN = '/* ═══ TRAITEMENT LOCAL — fin';
const CHEMIN_VENDOR = "'/vendor/pdf-lib/pdf-lib.esm.min.js'";

type Local = {
  fusionnerLocalement: (files: File[], onEtape?: (p: number) => void) => Promise<Blob>;
  OUTILS_LOCAUX: Record<string, { possible: (f: unknown[], e: unknown[]) => boolean }>;
};

let local: Local;
let fichierTemporaire = '';

beforeAll(async () => {
  const source = await readFile('public/app.js', 'utf8');
  const d = source.indexOf(BORNE_DEBUT);
  const f = source.indexOf(BORNE_FIN);
  if (d === -1 || f === -1 || f < d) {
    throw new Error('bornes du bloc de traitement local introuvables dans public/app.js');
  }
  const versNode = pathToFileURL(resolve('node_modules/pdf-lib/dist/pdf-lib.esm.min.js')).href;
  const bloc = source.slice(d, f).replace(CHEMIN_VENDOR, JSON.stringify(versNode));
  if (bloc.includes(CHEMIN_VENDOR)) throw new Error('le chemin de la bibliothèque n’a pas été réécrit');

  // Un vrai module, et non `new Function` : Node refuse l'import dynamique dans une fonction
  // construite à la volée (« A dynamic import callback was not specified »).
  fichierTemporaire = resolve('tmp', `fusion-locale-${process.pid}.mjs`);
  await writeFile(fichierTemporaire, `${bloc}\nexport { fusionnerLocalement, OUTILS_LOCAUX };\n`, 'utf8');
  local = (await import(pathToFileURL(fichierTemporaire).href)) as Local;
});

afterAll(async () => {
  if (fichierTemporaire) await rm(fichierTemporaire, { force: true });
});

/** Fabrique un PDF de `n` pages aux dimensions voulues — la taille sert à vérifier l'ordre. */
async function pdfDe(n: number, l: number, h: number, nom: string): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i += 1) doc.addPage([l, h]);
  const octets = await doc.save();
  return new File([octets], nom, { type: 'application/pdf' });
}

describe('fusion sans serveur', () => {
  it('assemble toutes les pages, dans l’ordre affiché', async () => {
    // Des formats différents par document : c'est ce qui rend l'ORDRE vérifiable. Compter les
    // pages ne dirait rien d'un assemblage qui les mélangerait.
    const a = await pdfDe(3, 300, 300, 'cours_1.pdf');
    const b = await pdfDe(2, 500, 200, 'cours_2 (1).pdf');
    const c = await pdfDe(1, 200, 400, 'cours_3.pdf');

    const blob = await local.fusionnerLocalement([a, b, c]);
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    const formats = doc.getPages().map((p) => `${Math.round(p.getWidth())}x${Math.round(p.getHeight())}`);

    expect(formats).toEqual([
      '300x300', '300x300', '300x300',
      '500x200', '500x200',
      '200x400',
    ]);
  });

  it('fait avancer la barre à chaque fichier', async () => {
    // Sans ce rappel, vingt fiches de cours défileraient derrière une barre immobile — soit
    // exactement l'impression de blocage qu'on cherche à supprimer.
    const etapes: number[] = [];
    await local.fusionnerLocalement(
      [await pdfDe(1, 300, 300, 'a.pdf'), await pdfDe(1, 300, 300, 'b.pdf'), await pdfDe(1, 300, 300, 'c.pdf')],
      (p) => etapes.push(p),
    );
    expect(etapes).toEqual([33, 67, 100]);
  });

  it('travaille sur une copie : retirer un fichier en cours de route ne l’ampute pas', async () => {
    // LE DÉFAUT QUE CE TEST EMPÊCHE DE REVENIR. La sélection est un tableau vivant, que les
    // boutons « retirer » et la zone de dépôt modifient EN PLACE — et ils restent actifs
    // pendant le traitement. La voie serveur y est insensible, son envoi étant bâti d'un seul
    // tenant ; la fusion locale, elle, parcourt la liste pendant plusieurs secondes.
    // Sans copie figée, retirer un fichier rendait un document amputé, téléchargé sans le
    // moindre avertissement — un résultat FAUX présenté comme juste.
    const vivante = [
      await pdfDe(1, 100, 100, 'a.pdf'),
      await pdfDe(1, 300, 300, 'b.pdf'),
      await pdfDe(1, 500, 500, 'c.pdf'),
    ];
    // On mutile LE TABLEAU QU'ON PASSE, pendant le traitement — figer la copie dans le test
    // ne prouverait que la justesse du test. La fonction doit se protéger elle-même.
    const promesse = local.fusionnerLocalement(vivante, () => { vivante.splice(1, 1); });
    const doc = await PDFDocument.load(await (await promesse).arrayBuffer());
    expect(doc.getPageCount(), 'les trois pages doivent survivre au retrait').toBe(3);
    expect(doc.getPages().map((p) => Math.round(p.getWidth()))).toEqual([100, 300, 500]);
  });

  it('refuse de se passer du serveur dès qu’un doute existe', () => {
    const regle = local.OUTILS_LOCAUX['pdf-merge'];
    expect(regle, 'la fusion doit figurer parmi les outils locaux').toBeTruthy();
    const pdf = (n: string, taille = 1024) => ({ name: n, size: taille });

    // Le cas nominal.
    expect(regle.possible([pdf('a.pdf'), pdf('b.pdf')], [])).toBe(true);

    // Un seul fichier : il n'y a rien à fusionner, et le serveur sait répondre proprement.
    expect(regle.possible([pdf('a.pdf')], [])).toBe(false);
    // Une option renseignée : seul le serveur sait l'honorer.
    expect(regle.possible([pdf('a.pdf'), pdf('b.pdf')], [['ordre', '2,1']])).toBe(false);
    // Un fichier qui n'est pas un PDF : on ne devine pas, on laisse le serveur trancher.
    expect(regle.possible([pdf('a.pdf'), pdf('b.docx')], [])).toBe(false);
    expect(regle.possible([], [])).toBe(false);

    // LA BORNE DE TAILLE. Mesuré : le pic de mémoire vaut environ trois fois l'entrée, les
    // tampons lus restant retenus jusqu'au `save()`. Aux limites du site (20 × 100 Mo) on
    // demanderait six gigaoctets à un téléphone — et un onglet tué par le système n'exécute
    // aucun `catch` : le repli lui-même ne rattraperait rien.
    const gros = 60 * 1024 * 1024;
    expect(regle.possible([pdf('a.pdf', gros), pdf('b.pdf', gros)], []), '120 Mo doivent partir au serveur').toBe(false);
    const moyen = 30 * 1024 * 1024;
    expect(regle.possible([pdf('a.pdf', moyen), pdf('b.pdf', moyen)], []), '60 Mo restent traitables en local').toBe(true);
  });

  it('propage l’échec, pour que l’appelant puisse repartir vers le serveur', async () => {
    // C'est la garantie que le visiteur ne perd jamais rien : un PDF illisible en local doit
    // REJETER, et non rendre un document vide qu'on lui téléchargerait sans rien dire.
    const pasUnPdf = new File([new Blob(['ceci n’est pas un pdf'])], 'faux.pdf', { type: 'application/pdf' });
    await expect(local.fusionnerLocalement([pasUnPdf, pasUnPdf])).rejects.toThrow();
  });

  it('la bibliothèque servie est bien celle du dépôt, au bit près', async () => {
    // Première version de ce test : « plus de 200 ko et contient PDFDocument ». N'importe quel
    // fichier JavaScript un peu gros la satisfaisait — elle ne prouvait rien. On compare donc
    // les empreintes : sans cela, la substitution faite au montage ci-dessus ferait tourner
    // l'épreuve sur un autre code que la production.
    const servie = await readFile('public/vendor/pdf-lib/pdf-lib.esm.min.js');
    const depot = await readFile('node_modules/pdf-lib/dist/pdf-lib.esm.min.js');
    const empreinte = (b: Buffer) => createHash('sha256').update(b).digest('hex');
    expect(empreinte(servie)).toBe(empreinte(depot));

    // Et le chemin doit rester celui de /vendor/, que le serveur met en cache trente jours ;
    // /assets/ ne garde qu'une heure, ce qui annulerait l'intérêt pour un visiteur qui revient.
    const source = await readFile('public/app.js', 'utf8');
    expect(source).toContain(CHEMIN_VENDOR);
  });
});
