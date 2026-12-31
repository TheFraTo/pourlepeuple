import { writeFile } from 'node:fs/promises';
import { outputPath } from '../../utils/tmp.js';
import { loadPdf } from './load.js';
import { AppError } from '../../utils/errors.js';
import { runHeavy } from '../../utils/concurrency.js';

type FieldValue = string | number | boolean;

/** Remplit les champs d'un formulaire PDF (AcroForm) à partir d'un objet {nom: valeur}. */
export function fillPdfForm(
  inputPath: string,
  values: Record<string, FieldValue>,
  flatten = false,
): Promise<string> {
  // Sous la file lourde : les deux refus 422 ci-dessous exigent le document chargé, ils ne
  // peuvent donc pas précéder la prise de créneau. C'est le seul de ces six services dans ce
  // cas — partout ailleurs les contrôles d'arguments restent dehors.
  return runHeavy(() => remplirFormulaire(inputPath, values, flatten));
}

async function remplirFormulaire(
  inputPath: string,
  values: Record<string, FieldValue>,
  flatten: boolean,
): Promise<string> {
  const doc = await loadPdf(inputPath);

  const form = doc.getForm();
  if (form.getFields().length === 0) {
    throw new AppError('Ce PDF ne contient pas de formulaire à remplir.', 422);
  }

  const names = new Set(form.getFields().map((f) => f.getName()));
  for (const [name, value] of Object.entries(values)) {
    if (!names.has(name)) continue; // champ inconnu → ignoré
    try {
      const field = form.getField(name);
      const kind = field.constructor.name;
      if (kind === 'PDFTextField') form.getTextField(name).setText(String(value));
      else if (kind === 'PDFCheckBox') {
        const cb = form.getCheckBox(name);
        if (value === true || value === '1' || value === 'true' || value === 'on') cb.check();
        else cb.uncheck();
      } else if (kind === 'PDFDropdown') form.getDropdown(name).select(String(value));
      else if (kind === 'PDFRadioGroup') form.getRadioGroup(name).select(String(value));
      else if (kind === 'PDFOptionList') form.getOptionList(name).select(String(value));
    } catch {
      // valeur incompatible avec le champ → ignorée
    }
  }

  if (flatten) form.flatten();

  const out = outputPath('formulaire.pdf');
  await writeFile(out, await doc.save());
  return out;
}
