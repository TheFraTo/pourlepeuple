import { describe, it, expect, beforeAll } from 'vitest';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { runHeavy, heavyStats } from '../../src/utils/concurrency.js';
import { outputPath } from '../../src/utils/tmp.js';
import { attachToPdf } from '../../src/services/pdf/attach.service.js';
import { fillPdfForm } from '../../src/services/pdf/fill-form.service.js';
import { flattenPdf } from '../../src/services/pdf/flatten.service.js';
import { stripPdfMetadata } from '../../src/services/pdf/metadata.service.js';
import { addHeaderFooter, addBates } from '../../src/services/pdf/stamp.service.js';
import { signPdfVisual } from '../../src/services/pdf/sign-visual.service.js';

/**
 * Le pendant PDF de `file-image-couverture.test.ts`.
 *
 * Six services faisaient leur travail pdf-lib SANS aucune limite de concurrence, alors que
 * tous leurs voisins passaient par la file lourde et que le budget mémoire du serveur est
 * calculé SUR CETTE BORNE. Seul un recensement systématique les trouve tous.
 *
 * Le coût est réel et mesuré : `PDFDocument.load()` matérialise le document entier et
 * `save()` le re-sérialise. Sur 1 000 pages, 301 ms de chargement, 827 ms de sauvegarde et
 * 82 Mo de mémoire de travail — pour un fichier d'entrée d'un seul mégaoctet, quand le
 * plafond de téléversement est à 100 Mo.
 *
 * MÉTHODE, identique au test image : on sature la file, on lance le service, et l'on exige
 * que sa résolution soit POSTÉRIEURE à la libération. Aucun seuil de temps — un seuil peut
 * passer par hasard sous charge, et les fichiers de test tournent en parallèle.
 *
 * RÈGLE DE MAINTENANCE : tout service qui charge ou enregistre un PDF avec pdf-lib figure
 * dans cette table. En ajouter un sans l'inscrire ici, c'est rouvrir le trou en silence.
 */

let pdf = '';
let formulaire = '';
let piece = '';
let signature = '';

beforeAll(async () => {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]);
  doc.addPage([300, 400]);
  pdf = outputPath('couv-pdf.pdf');
  await writeFile(pdf, Buffer.from(await doc.save()));

  const avecForm = await PDFDocument.create();
  const page = avecForm.addPage([300, 200]);
  const police = await avecForm.embedFont(StandardFonts.Helvetica);
  const champ = avecForm.getForm().createTextField('nom');
  champ.addToPage(page, { x: 20, y: 120, width: 200, height: 24, font: police });
  formulaire = outputPath('couv-formulaire.pdf');
  await writeFile(formulaire, Buffer.from(await avecForm.save()));

  piece = outputPath('couv-piece.txt');
  await writeFile(piece, Buffer.from('piece jointe', 'utf8'));

  signature = outputPath('couv-signature.png');
  await writeFile(signature, await sharp({
    create: { width: 120, height: 40, channels: 3, background: { r: 20, g: 20, b: 20 } },
  }).png().toBuffer());
});

/** Occupe tous les créneaux ; rend la fonction qui les libère. */
async function saturer(): Promise<() => void> {
  const max = heavyStats().max;
  let ouvrir!: () => void;
  const barriere = new Promise<void>((r) => { ouvrir = r; });
  const pris: Array<Promise<unknown>> = [];
  for (let i = 0; i < max; i += 1) pris.push(runHeavy(() => barriere));
  // On attend que la file soit réellement pleine, sinon le service testé pourrait se
  // glisser dans un créneau encore libre et le test ne prouverait rien.
  while (heavyStats().active < max) await new Promise((r) => setTimeout(r, 5));
  return () => { ouvrir(); void Promise.all(pris); };
}

const CAS: Array<[string, () => Promise<unknown>]> = [
  ['piece-jointe', () => attachToPdf(pdf, piece, 'note.txt')],
  ['remplir-formulaire', () => fillPdfForm(formulaire, { nom: 'Camille' })],
  ['aplatir', () => flattenPdf(formulaire)],
  ['retirer-metadonnees', () => stripPdfMetadata(pdf)],
  ['entete-pied', () => addHeaderFooter(pdf, { header: 'haut', footer: 'bas' })],
  ['numerotation-bates', () => addBates(pdf, { prefix: 'PIECE-' })],
  ['signature-visuelle', () => signPdfVisual(pdf, signature, {})],
];

describe('couverture de la file lourde — les services PDF attendent leur tour', () => {
  it.each(CAS)('%s attend son tour', async (_nom, lancer) => {
    const relacher = await saturer();

    let finiA = 0;
    const travail = lancer().then(
      (v) => { finiA = Date.now(); return v; },
      (e) => { finiA = Date.now(); return e as Error; },
    );

    // Laisser au service le temps de faire tout ce qu'il peut faire HORS file. S'il en
    // sortait sans jamais demander de créneau, il aurait terminé avant qu'on relâche.
    await new Promise((r) => setTimeout(r, 250));
    const libereA = Date.now();
    relacher();
    await travail;

    expect(finiA, 'terminé avant la libération : ce service ne passe pas par la file')
      .toBeGreaterThanOrEqual(libereA);
  }, 20_000);

  it('les refus bon marché n’attendent PAS de créneau', async () => {
    // Le pendant du test précédent, et il compte autant : une requête invalide doit être
    // refusée sans consommer une place, sinon un flot de requêtes fautives suffit à bloquer
    // la file pour tout le monde.
    const relacher = await saturer();
    try {
      await expect(addHeaderFooter(pdf, {})).rejects.toThrow(/en-tête/i);
      await expect(signPdfVisual(pdf, signature, { position: 'nulle-part' })).rejects.toThrow(/Position/i);
      await expect(signPdfVisual(pdf, piece, {})).rejects.toThrow(/PNG ou JPG/i);
    } finally {
      relacher();
    }
  }, 20_000);
});
