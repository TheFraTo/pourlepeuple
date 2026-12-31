// Générateurs de documents — formulaire → PDF, 100 % navigateur (aucun appel serveur).
// Widget INLINE monté dans #view (comme les calculatrices). PDF généré avec pdf-lib (vendoré).
//
// Framework : un registre DOCS[id] = { fields, total?(vals), filename?(vals), build(vals, ctx) }.
//   - fields[] : structure { key, type, half?, required?, default?, options?, min?, item? } ; les
//     LIBELLÉS/placeholders/exemples sont localisés et viennent de I18N[locale].docs[id] (repli fr).
//   - total(vals, t) : (optionnel) total affiché en direct (string déjà formatée + libellé localisé `t`).
//   - build(vals, ctx) : async → Uint8Array des octets PDF. ctx = { L, t, font, bold, ink, soft, rgb, ... }.
// i18n : fr (source de vérité), en, es, tr. fr/en/es → Helvetica (WinAnsi). tr → police TTF embarquée
//   (Liberation Sans, latin étendu turc ğ/ş/İ/ı) via @pdf-lib/fontkit vendoré, car Helvetica ne couvre pas le turc.
// Ajouter un modèle = entrée DOCS (structure) + bloc fr/en/es/tr dans I18N (+ outil dans tools.ts/i18n + EDITOR_TOOLS).

const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

const SHIELD = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';

// Parse un nombre saisi (virgule OU point en décimale, espaces = milliers). Vide/invalide → 0.
function money(v) {
  if (v == null) return 0;
  const s = String(v).trim().replace(/\s| /g, '').replace(',', '.');
  if (s === '') return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}
// Intl insère U+202F (espace fine insécable) ou U+00A0 comme séparateur de milliers ; la police
// Helvetica (encodage WinAnsi de pdf-lib) ne sait pas les encoder → on les remplace par une espace
// ordinaire. Le rendu « 1 234,56 € » reste identique à l'œil. (La police turque embarquée encode
// l'U+00A0 sans souci, mais on normalise pareil pour un rendu cohérent.)
// Espaces fines/insécables des séparateurs de milliers Intl (U+202F, U+00A0, U+2009, U+2007, U+2008)
// → espace ordinaire (échappements \u pour être robustes à toute ré-écriture du fichier).
const wansi = (s) => String(s).replace(/[\u202f\u00a0\u2009\u2007\u2008]/g, " ");
// Sanitise un texte saisi pour Helvetica/WinAnsi (cp1252) : espaces exotiques (U+2000–U+200B, U+202F,
// U+00A0, U+3000, U+FEFF) -> espace ordinaire ; guillemets courbes/tirets longs/euro restent dans
// cp1252 donc OK. Evite l'erreur "WinAnsi cannot encode". Échappements \u (robustes).
const win = (s) => String(s == null ? '' : s)
  .replace(/[\u2000-\u200b\u202f\u00a0\u3000\ufeff]/g, ' ');
// Locale Intl par langue de page (formatage des nombres/dates dans le PDF). fr = inchangé.
const INTL = { fr: 'fr-FR', en: 'en-US', es: 'es-ES', tr: 'tr-TR' };
// Montant → format localisé à 2 décimales. fr : « 1 234,50 ». (wansi pour Helvetica.)
function fmtEur(n, L = 'fr') {
  return wansi(new Intl.NumberFormat(INTL[L] || 'fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0));
}
// Nombre sans décimales forcées (quantités, taux) : « 2 », « 1,5 », « 20 » (fr).
function fmtNum(n, L = 'fr') {
  return wansi(new Intl.NumberFormat(INTL[L] || 'fr-FR', { maximumFractionDigits: 3 }).format(Number.isFinite(n) ? n : 0));
}
// Date « YYYY-MM-DD » (valeur d'un <input type=date>) → format localisé. fr/es : « JJ/MM/AAAA ».
// en : « MM/DD/YYYY ». tr : « GG.AA.YYYY ». Vide → ''. (Construit à midi local pour éviter tout décalage.)
const DATE_ORDER = { fr: 'dmy', es: 'dmy', en: 'mdy', tr: 'dmy' };
const DATE_SEP = { fr: '/', es: '/', en: '/', tr: '.' };
function fmtDate(v, L = 'fr') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim());
  if (!m) return String(v || '').trim();
  const [, y, mo, d] = m;
  const sep = DATE_SEP[L] || '/';
  return (DATE_ORDER[L] === 'mdy' ? `${mo}${sep}${d}${sep}${y}` : `${d}${sep}${mo}${sep}${y}`);
}
// Compat FR (utilisé par _internals/tests) : date FR JJ/MM/AAAA.
const fmtDateFr = (v) => fmtDate(v, 'fr');
// Date du jour au format natif d'un <input type=date> (YYYY-MM-DD), en heure locale.
function todayISO() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// Slug ASCII minimal pour le nom de fichier (« juin 2026 » → « juin-2026 »).
function slug(s) {
  return String(s || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'document';
}

// ════════════════════ Polices PDF (Helvetica latin / TTF turc) ════════════════════
// Pour fr/en/es : StandardFonts.Helvetica (aucun téléchargement). Pour tr : police TTF Unicode
// latine étendue (Liberation Sans) embarquée via fontkit — Helvetica ne rend pas ğ/ş/İ/ı.
let _trFontCache = null; // { regBuf, boldBuf } — buffers TTF mis en cache (fetch une seule fois).
async function makeFonts(doc, L, StandardFonts) {
  if (L !== 'tr') {
    return {
      font: await doc.embedFont(StandardFonts.Helvetica),
      bold: await doc.embedFont(StandardFonts.HelveticaBold),
    };
  }
  // Turc : fontkit + Liberation Sans (regular + bold), vendorés sous /vendor.
  const fontkit = (await import('/vendor/pdf-lib/fontkit.min.mjs')).default;
  doc.registerFontkit(fontkit);
  if (!_trFontCache) {
    const [regBuf, boldBuf] = await Promise.all([
      fetch('/vendor/fonts/LiberationSans-Regular.ttf').then((r) => r.arrayBuffer()),
      fetch('/vendor/fonts/LiberationSans-Bold.ttf').then((r) => r.arrayBuffer()),
    ]);
    _trFontCache = { regBuf, boldBuf };
  }
  return {
    font: await doc.embedFont(_trFontCache.regBuf, { subset: true }),
    bold: await doc.embedFont(_trFontCache.boldBuf, { subset: true }),
  };
}

// ════════════════════ Dictionnaire i18n (fr source · en · es · tr) ════════════════════
// Chaînes UI partagées (bouton, note, total générique, mention pourlepeuple.fr) + par document :
//   meta : { title } (titre du PDF), fields : { <key>: label } (+ ph/examples optionnels via PH/EX),
//   pdf  : phrases dessinées dans le PDF.
// Repli : toute langue manquante retombe sur fr.
const UI = {
  fr: {
    download: 'Télécharger le PDF', generating: 'Génération…', done: '✓ PDF téléchargé.',
    error: 'Erreur lors de la génération du PDF.',
    privacy: '100 % dans votre navigateur — aucune donnée n’est envoyée.',
    examplesLab: 'Exemples — cliquez pour insérer :',
    deleteRow: 'Supprimer cette ligne', nowm: 'Retirer la petite mention « pourlepeuple.fr » en bas du document',
    req: 'requis',
  },
  en: {
    download: 'Download PDF', generating: 'Generating…', done: '✓ PDF downloaded.',
    error: 'Error while generating the PDF.',
    privacy: '100% in your browser — no data is sent.',
    examplesLab: 'Examples — click to insert:',
    deleteRow: 'Remove this row', nowm: 'Remove the small “pourlepeuple.fr” note at the bottom of the document',
    req: 'required',
  },
  es: {
    download: 'Descargar el PDF', generating: 'Generando…', done: '✓ PDF descargado.',
    error: 'Error al generar el PDF.',
    privacy: '100 % en tu navegador — no se envía ningún dato.',
    examplesLab: 'Ejemplos — haz clic para insertar:',
    deleteRow: 'Eliminar esta fila', nowm: 'Quitar la pequeña mención «pourlepeuple.fr» al pie del documento',
    req: 'obligatorio',
  },
  tr: {
    download: 'PDF indir', generating: 'Oluşturuluyor…', done: '✓ PDF indirildi.',
    error: 'PDF oluşturulurken hata oluştu.',
    privacy: '%100 tarayıcınızda — hiçbir veri gönderilmez.',
    examplesLab: 'Örnekler — eklemek için tıklayın:',
    deleteRow: 'Bu satırı kaldır', nowm: 'Belgenin altındaki küçük « pourlepeuple.fr » ibaresini kaldır',
    req: 'zorunlu',
  },
};

// Libellé « généré avec pourlepeuple.fr » par document × langue (pied de page).
const WM = {
  quittance: { fr: 'Quittance générée avec pourlepeuple.fr', en: 'Receipt generated with pourlepeuple.fr', es: 'Recibo generado con pourlepeuple.fr', tr: 'pourlepeuple.fr ile oluşturulan makbuz' },
  attestation: { fr: 'Attestation générée avec pourlepeuple.fr', en: 'Statement generated with pourlepeuple.fr', es: 'Declaración generada con pourlepeuple.fr', tr: 'pourlepeuple.fr ile oluşturulan beyan' },
  facture: { fr: 'Facture générée avec pourlepeuple.fr', en: 'Invoice generated with pourlepeuple.fr', es: 'Factura generada con pourlepeuple.fr', tr: 'pourlepeuple.fr ile oluşturulan fatura' },
  cv: { fr: 'CV généré avec pourlepeuple.fr', en: 'CV generated with pourlepeuple.fr', es: 'CV generado con pourlepeuple.fr', tr: 'pourlepeuple.fr ile oluşturulan özgeçmiş' },
};

const I18N = {
  // ════════ Quittance de loyer ════════
  quittance: {
    fr: {
      meta: { title: 'QUITTANCE DE LOYER' },
      fields: {
        bailleur: 'Nom du bailleur', adresseBailleur: 'Adresse du bailleur',
        locataire: 'Nom du/des locataire(s)', adresseLogement: 'Adresse du logement loué',
        mois: 'Mois concerné', loyer: 'Loyer hors charges (€)', charges: 'Charges (€)',
        datePaiement: 'Date de paiement', lieu: 'Fait à (lieu)', date: 'Le',
      },
      ph: { bailleur: 'Jean Dupont', adresseBailleur: '8 rue de la Paix, 75002 Paris', locataire: 'Marie Martin', adresseLogement: '12 rue des Lilas, 75011 Paris', mois: 'juin 2026', loyer: '750', charges: '50', lieu: 'Paris' },
      total: 'Total (loyer + charges)',
      pdf: {
        monthOf: (m) => 'Mois de ' + m,
        // corps : « Je soussigné(e) {bail}[, demeurant {adrB}], propriétaire du logement situé {adrL}, déclare avoir reçu de {loc} la somme de {tot} € au titre du paiement du loyer et des charges pour la période de {mois}, et lui en donne quittance, sous réserve de tous mes droits. »
        body: (bail, adrB, adrL, loc, tot, mois) =>
          'Je soussigné(e) ' + bail + (adrB ? ', demeurant ' + adrB : '') +
          ', propriétaire du logement situé ' + adrL +
          ', déclare avoir reçu de ' + loc + ' la somme de ' + tot + ' € au titre du paiement du loyer et des charges pour la période de ' +
          mois + ', et lui en donne quittance, sous réserve de tous mes droits.',
        rentLabel: 'Loyer hors charges :', chargesLabel: 'Charges :', totalLabel: 'Total :',
        paidOn: (d) => 'Paiement reçu le ' + d + '.',
        madeAt: (lieu, d) => 'Fait à ' + lieu + ', le ' + d + '.',
        signature: 'Signature du bailleur',
        note: 'Cette quittance annule tous les reçus qui auraient pu être établis précédemment en cas de paiement partiel.',
        currency: '€',
      },
    },
    en: {
      meta: { title: 'RENT RECEIPT' },
      fields: {
        bailleur: 'Landlord’s name', adresseBailleur: 'Landlord’s address',
        locataire: 'Tenant(s) name', adresseLogement: 'Address of the rented property',
        mois: 'Period (month)', loyer: 'Rent excl. charges (€)', charges: 'Charges (€)',
        datePaiement: 'Payment date', lieu: 'Place', date: 'Date',
      },
      ph: { bailleur: 'John Smith', adresseBailleur: '8 Oak Street, London', locataire: 'Mary Jones', adresseLogement: '12 Lily Road, London', mois: 'June 2026', loyer: '750', charges: '50', lieu: 'London' },
      total: 'Total (rent + charges)',
      pdf: {
        monthOf: (m) => 'Period: ' + m,
        body: (bail, adrB, adrL, loc, tot, mois) =>
          'I, the undersigned ' + bail + (adrB ? ', residing at ' + adrB : '') +
          ', landlord of the property located at ' + adrL +
          ', acknowledge having received from ' + loc + ' the sum of ' + tot + ' € in payment of the rent and charges for the period of ' +
          mois + ', and hereby give receipt for it, without prejudice to any of my rights.',
        rentLabel: 'Rent excl. charges:', chargesLabel: 'Charges:', totalLabel: 'Total:',
        paidOn: (d) => 'Payment received on ' + d + '.',
        madeAt: (lieu, d) => 'Done at ' + lieu + ', on ' + d + '.',
        signature: 'Landlord’s signature',
        note: 'This receipt cancels any receipts that may have been issued previously in the event of partial payment.',
        currency: '€',
      },
    },
    es: {
      meta: { title: 'RECIBO DE ALQUILER' },
      fields: {
        bailleur: 'Nombre del arrendador', adresseBailleur: 'Dirección del arrendador',
        locataire: 'Nombre del/los inquilino(s)', adresseLogement: 'Dirección de la vivienda alquilada',
        mois: 'Mes correspondiente', loyer: 'Alquiler sin gastos (€)', charges: 'Gastos (€)',
        datePaiement: 'Fecha de pago', lieu: 'Lugar', date: 'Fecha',
      },
      ph: { bailleur: 'Juan Pérez', adresseBailleur: 'Calle Mayor 8, Madrid', locataire: 'María García', adresseLogement: 'Calle de los Lirios 12, Madrid', mois: 'junio de 2026', loyer: '750', charges: '50', lieu: 'Madrid' },
      total: 'Total (alquiler + gastos)',
      pdf: {
        monthOf: (m) => 'Mes de ' + m,
        body: (bail, adrB, adrL, loc, tot, mois) =>
          'Yo, el/la abajo firmante ' + bail + (adrB ? ', con domicilio en ' + adrB : '') +
          ', propietario/a de la vivienda situada en ' + adrL +
          ', declaro haber recibido de ' + loc + ' la cantidad de ' + tot + ' € en concepto de pago del alquiler y los gastos correspondientes al período de ' +
          mois + ', y le otorgo el presente recibo, sin perjuicio de todos mis derechos.',
        rentLabel: 'Alquiler sin gastos:', chargesLabel: 'Gastos:', totalLabel: 'Total:',
        paidOn: (d) => 'Pago recibido el ' + d + '.',
        madeAt: (lieu, d) => 'Hecho en ' + lieu + ', el ' + d + '.',
        signature: 'Firma del arrendador',
        note: 'Este recibo anula cualquier recibo que se hubiera podido emitir anteriormente en caso de pago parcial.',
        currency: '€',
      },
    },
    tr: {
      meta: { title: 'KİRA MAKBUZU' },
      fields: {
        bailleur: 'Kiraya verenin adı', adresseBailleur: 'Kiraya verenin adresi',
        locataire: 'Kiracı(lar)ın adı', adresseLogement: 'Kiralanan konutun adresi',
        mois: 'İlgili ay', loyer: 'Kira (aidat hariç) (€)', charges: 'Aidat (€)',
        datePaiement: 'Ödeme tarihi', lieu: 'Düzenlenme yeri', date: 'Tarih',
      },
      ph: { bailleur: 'Ahmet Yılmaz', adresseBailleur: 'İstiklal Caddesi 8, İstanbul', locataire: 'Ayşe Demir', adresseLogement: 'Lale Sokak 12, İstanbul', mois: 'Haziran 2026', loyer: '750', charges: '50', lieu: 'İstanbul' },
      total: 'Toplam (kira + aidat)',
      pdf: {
        monthOf: (m) => 'Ay: ' + m,
        body: (bail, adrB, adrL, loc, tot, mois) =>
          'Aşağıda imzası bulunan ben ' + bail + (adrB ? ', ' + adrB + ' adresinde ikamet eden' : '') +
          ', ' + adrL + ' adresinde bulunan konutun mal sahibi olarak, ' +
          mois + ' dönemine ait kira ve aidat ödemesi karşılığında ' + loc + ' adlı kişiden ' + tot +
          ' € tutarını aldığımı ve tüm haklarım saklı kalmak kaydıyla işbu makbuzu verdiğimi beyan ederim.',
        rentLabel: 'Kira (aidat hariç):', chargesLabel: 'Aidat:', totalLabel: 'Toplam:',
        paidOn: (d) => 'Ödeme ' + d + ' tarihinde alındı.',
        madeAt: (lieu, d) => lieu + ', ' + d + ' tarihinde düzenlenmiştir.',
        signature: 'Kiraya verenin imzası',
        note: 'Bu makbuz, kısmi ödeme durumunda daha önce düzenlenmiş olabilecek tüm makbuzları geçersiz kılar.',
        currency: '€',
      },
    },
  },

  // ════════ Attestation sur l'honneur ════════
  attestation: {
    fr: {
      meta: { title: 'ATTESTATION SUR L’HONNEUR' },
      civilite: [['', '—'], ['M.', 'M.'], ['Mme', 'Mme']],
      fields: {
        civilite: 'Civilité', nom: 'Nom et prénom', naissance: 'Né(e) le',
        lieuNaissance: 'À (lieu de naissance)', adresse: 'Demeurant (adresse)',
        objet: 'Objet de l’attestation', lieu: 'Fait à (lieu)', date: 'Le',
      },
      ph: { nom: 'Marie Martin', lieuNaissance: 'Lyon', adresse: '12 rue des Lilas, 75011 Paris', lieu: 'Paris',
        objet: 'atteste sur l’honneur héberger M. Jean Dupont à mon domicile depuis le 1er janvier 2026' },
      examples: [
        'atteste sur l’honneur héberger M./Mme … à mon domicile depuis le …',
        'atteste sur l’honneur être hébergé(e) à titre gratuit par M./Mme … depuis le …',
        'atteste sur l’honneur que les renseignements indiqués ci-dessus sont exacts',
        'atteste sur l’honneur résider à l’adresse mentionnée ci-dessus',
        'atteste sur l’honneur ne percevoir aucun autre revenu que …',
        'atteste sur l’honneur être le parent / représentant légal de l’enfant …, né(e) le …',
      ],
      pdf: {
        // « Je soussigné(e) [civ ]{nom}, né(e) le {naiss} à {lieuN}, demeurant {adr}, {objet}. »
        body: (civ, nom, naiss, lieuN, adr, objet, endsPunct) =>
          'Je soussigné(e) ' + (civ ? civ + ' ' : '') + nom +
          ', né(e) le ' + naiss + ' à ' + lieuN +
          ', demeurant ' + adr + ', ' + objet + (endsPunct ? '' : '.'),
        forWhatever: 'Fait pour servir et valoir ce que de droit.',
        madeAt: (lieu, d) => 'Fait à ' + lieu + ', le ' + d + '.',
        signature: 'Signature',
        // Mention légale FR (art. 441-7 du Code pénal).
        note: 'Je suis informé(e) qu’une fausse attestation est punie d’un an d’emprisonnement et de 15 000 € d’amende (art. 441-7 du Code pénal).',
      },
    },
    en: {
      meta: { title: 'SWORN STATEMENT' },
      civilite: [['', '—'], ['Mr', 'Mr'], ['Ms', 'Ms']],
      fields: {
        civilite: 'Title', nom: 'Full name', naissance: 'Date of birth',
        lieuNaissance: 'Place of birth', adresse: 'Address',
        objet: 'Subject of the statement', lieu: 'Place', date: 'Date',
      },
      ph: { nom: 'Mary Jones', lieuNaissance: 'Manchester', adresse: '12 Lily Road, London', lieu: 'London',
        objet: 'solemnly declare that I have been hosting Mr John Smith at my home since 1 January 2026' },
      examples: [
        'solemnly declare that I host Mr/Ms … at my home since …',
        'solemnly declare that I am hosted free of charge by Mr/Ms … since …',
        'solemnly declare that the information given above is accurate',
        'solemnly declare that I reside at the address mentioned above',
        'solemnly declare that I receive no income other than …',
        'solemnly declare that I am the parent / legal guardian of the child …, born on …',
      ],
      pdf: {
        body: (civ, nom, naiss, lieuN, adr, objet, endsPunct) =>
          'I, the undersigned, ' + (civ ? civ + ' ' : '') + nom +
          ', born on ' + naiss + ' in ' + lieuN +
          ', residing at ' + adr + ', ' + objet + (endsPunct ? '' : '.'),
        forWhatever: 'Issued to serve and be valid as of right.',
        madeAt: (lieu, d) => 'Done at ' + lieu + ', on ' + d + '.',
        signature: 'Signature',
        // Mention neutre (pas de droit FR en EN).
        note: 'I am aware that making a false statement may be punishable by law.',
      },
    },
    es: {
      meta: { title: 'DECLARACIÓN JURADA' },
      civilite: [['', '—'], ['Sr.', 'Sr.'], ['Sra.', 'Sra.']],
      fields: {
        civilite: 'Tratamiento', nom: 'Nombre y apellidos', naissance: 'Fecha de nacimiento',
        lieuNaissance: 'Lugar de nacimiento', adresse: 'Domicilio',
        objet: 'Objeto de la declaración', lieu: 'Lugar', date: 'Fecha',
      },
      ph: { nom: 'María García', lieuNaissance: 'Sevilla', adresse: 'Calle de los Lirios 12, Madrid', lieu: 'Madrid',
        objet: 'declaro bajo juramento que alojo a D. Juan Pérez en mi domicilio desde el 1 de enero de 2026' },
      examples: [
        'declaro bajo juramento que alojo a D./D.ª … en mi domicilio desde el …',
        'declaro bajo juramento que estoy alojado/a de forma gratuita por D./D.ª … desde el …',
        'declaro bajo juramento que los datos indicados arriba son exactos',
        'declaro bajo juramento que resido en la dirección mencionada arriba',
        'declaro bajo juramento que no percibo ningún otro ingreso que …',
        'declaro bajo juramento que soy el progenitor / representante legal del menor …, nacido/a el …',
      ],
      pdf: {
        body: (civ, nom, naiss, lieuN, adr, objet, endsPunct) =>
          'Yo, el/la abajo firmante, ' + (civ ? civ + ' ' : '') + nom +
          ', nacido/a el ' + naiss + ' en ' + lieuN +
          ', con domicilio en ' + adr + ', ' + objet + (endsPunct ? '' : '.'),
        forWhatever: 'Expedida para que surta los efectos oportunos.',
        madeAt: (lieu, d) => 'Hecho en ' + lieu + ', el ' + d + '.',
        signature: 'Firma',
        note: 'Soy consciente de que prestar una declaración falsa puede ser sancionado por la ley.',
      },
    },
    tr: {
      meta: { title: 'YEMİNLİ BEYAN' },
      civilite: [['', '—'], ['Bay', 'Bay'], ['Bayan', 'Bayan']],
      fields: {
        civilite: 'Hitap', nom: 'Ad ve soyad', naissance: 'Doğum tarihi',
        lieuNaissance: 'Doğum yeri', adresse: 'İkamet adresi',
        objet: 'Beyanın konusu', lieu: 'Düzenlenme yeri', date: 'Tarih',
      },
      ph: { nom: 'Ayşe Demir', lieuNaissance: 'İzmir', adresse: 'Lale Sokak 12, İstanbul', lieu: 'İstanbul',
        objet: 'Bay Ahmet Yılmaz’ı 1 Ocak 2026 tarihinden itibaren evimde misafir ettiğimi şeref ve namusum üzerine beyan ederim' },
      examples: [
        'Bay/Bayan …’ı … tarihinden itibaren evimde misafir ettiğimi beyan ederim',
        'Bay/Bayan … tarafından … tarihinden itibaren ücretsiz olarak misafir edildiğimi beyan ederim',
        'yukarıda belirtilen bilgilerin doğru olduğunu beyan ederim',
        'yukarıda belirtilen adreste ikamet ettiğimi beyan ederim',
        '…’dan başka hiçbir gelirim olmadığını beyan ederim',
        '… tarihinde doğan … adlı çocuğun ebeveyni / yasal velisi olduğumu beyan ederim',
      ],
      pdf: {
        body: (civ, nom, naiss, lieuN, adr, objet, endsPunct) =>
          'Aşağıda imzası bulunan ben, ' + (civ ? civ + ' ' : '') + nom +
          ', ' + naiss + ' tarihinde ' + lieuN + ' doğumlu, ' + adr + ' adresinde ikamet etmekteyim ve ' +
          objet + (endsPunct ? '' : '.'),
        forWhatever: 'İşbu beyan, gereği için düzenlenmiştir.',
        madeAt: (lieu, d) => lieu + ', ' + d + ' tarihinde düzenlenmiştir.',
        signature: 'İmza',
        note: 'Yanlış beyanda bulunmanın kanunen cezalandırılabileceğinin bilincindeyim.',
      },
    },
  },

  // ════════ Facture / Devis ════════
  facture: {
    fr: {
      meta: { title: 'FACTURE' },
      fields: {
        emetteurNom: 'Émetteur — nom ou société', emetteurAdresse: 'Émetteur — adresse',
        emetteurSiret: 'Émetteur — SIRET', clientNom: 'Client — nom', clientAdresse: 'Client — adresse',
        numero: 'Numéro', date: 'Date', lignes: 'Lignes', tva: 'Taux de TVA (%)',
        franchise: 'TVA non applicable, art. 293 B du CGI',
        desc: 'Description', qte: 'Quantité', pu: 'Prix unitaire HT (€)',
      },
      ph: { emetteurNom: 'Atelier Dupont', emetteurAdresse: '8 rue de la Paix, 75002 Paris', emetteurSiret: '123 456 789 00012', clientNom: 'Société Martin', clientAdresse: '5 avenue des Champs, 75008 Paris', numero: '2026-001', desc: 'Prestation de conseil', qte: '1', pu: '500' },
      addLine: 'Ajouter une ligne', total: 'Total TTC',
      pdf: {
        invoiceWord: 'FACTURE', numberPrefix: 'N° ', datePrefix: 'Date : ',
        fromLabel: 'ÉMETTEUR', toLabel: 'FACTURÉ À', siretPrefix: 'SIRET : ',
        thDesc: 'DESCRIPTION', thQty: 'QTÉ', thPu: 'PU HT', thTotal: 'TOTAL HT',
        totalHt: 'Total HT', vat: (rate) => 'TVA ' + rate + ' %', totalTtc: 'Total TTC',
        franchiseNote: 'TVA non applicable, art. 293 B du CGI.',
        currency: '€', emptyDesc: '—',
      },
    },
    en: {
      meta: { title: 'INVOICE' },
      fields: {
        emetteurNom: 'Issuer — name or company', emetteurAdresse: 'Issuer — address',
        emetteurSiret: 'Issuer — tax/registration no.', clientNom: 'Client — name', clientAdresse: 'Client — address',
        numero: 'Number', date: 'Date', lignes: 'Items', tva: 'VAT rate (%)',
        franchise: 'VAT not applicable',
        desc: 'Description', qte: 'Quantity', pu: 'Unit price excl. VAT (€)',
      },
      ph: { emetteurNom: 'Smith Studio', emetteurAdresse: '8 Oak Street, London', emetteurSiret: 'GB123456789', clientNom: 'Jones Ltd', clientAdresse: '5 Park Avenue, London', numero: '2026-001', desc: 'Consulting services', qte: '1', pu: '500' },
      addLine: 'Add a row', total: 'Total incl. VAT',
      pdf: {
        invoiceWord: 'INVOICE', numberPrefix: 'No. ', datePrefix: 'Date: ',
        fromLabel: 'FROM', toLabel: 'BILLED TO', siretPrefix: 'Reg. no.: ',
        thDesc: 'DESCRIPTION', thQty: 'QTY', thPu: 'UNIT', thTotal: 'TOTAL',
        totalHt: 'Subtotal', vat: (rate) => 'VAT ' + rate + ' %', totalTtc: 'Total',
        franchiseNote: 'VAT not applicable.',
        currency: '€', emptyDesc: '—',
      },
    },
    es: {
      meta: { title: 'FACTURA' },
      fields: {
        emetteurNom: 'Emisor — nombre o empresa', emetteurAdresse: 'Emisor — dirección',
        emetteurSiret: 'Emisor — NIF/CIF', clientNom: 'Cliente — nombre', clientAdresse: 'Cliente — dirección',
        numero: 'Número', date: 'Fecha', lignes: 'Líneas', tva: 'Tipo de IVA (%)',
        franchise: 'IVA no aplicable',
        desc: 'Descripción', qte: 'Cantidad', pu: 'Precio unitario sin IVA (€)',
      },
      ph: { emetteurNom: 'Taller Pérez', emetteurAdresse: 'Calle Mayor 8, Madrid', emetteurSiret: 'B12345678', clientNom: 'García S.L.', clientAdresse: 'Avenida de la Castellana 5, Madrid', numero: '2026-001', desc: 'Servicios de consultoría', qte: '1', pu: '500' },
      addLine: 'Añadir una línea', total: 'Total con IVA',
      pdf: {
        invoiceWord: 'FACTURA', numberPrefix: 'N.º ', datePrefix: 'Fecha: ',
        fromLabel: 'EMISOR', toLabel: 'FACTURAR A', siretPrefix: 'NIF/CIF: ',
        thDesc: 'DESCRIPCIÓN', thQty: 'CANT.', thPu: 'PRECIO', thTotal: 'TOTAL',
        totalHt: 'Base imponible', vat: (rate) => 'IVA ' + rate + ' %', totalTtc: 'Total',
        franchiseNote: 'IVA no aplicable.',
        currency: '€', emptyDesc: '—',
      },
    },
    tr: {
      meta: { title: 'FATURA' },
      fields: {
        emetteurNom: 'Düzenleyen — ad veya firma', emetteurAdresse: 'Düzenleyen — adres',
        emetteurSiret: 'Düzenleyen — vergi no.', clientNom: 'Müşteri — ad', clientAdresse: 'Müşteri — adres',
        numero: 'Numara', date: 'Tarih', lignes: 'Kalemler', tva: 'KDV oranı (%)',
        franchise: 'KDV uygulanmaz',
        desc: 'Açıklama', qte: 'Miktar', pu: 'Birim fiyat (KDV hariç) (€)',
      },
      ph: { emetteurNom: 'Yılmaz Atölye', emetteurAdresse: 'İstiklal Caddesi 8, İstanbul', emetteurSiret: '1234567890', clientNom: 'Demir Ltd.', clientAdresse: 'Bağdat Caddesi 5, İstanbul', numero: '2026-001', desc: 'Danışmanlık hizmeti', qte: '1', pu: '500' },
      addLine: 'Satır ekle', total: 'Toplam (KDV dahil)',
      pdf: {
        invoiceWord: 'FATURA', numberPrefix: 'No. ', datePrefix: 'Tarih: ',
        fromLabel: 'DÜZENLEYEN', toLabel: 'ALICI', siretPrefix: 'Vergi no.: ',
        thDesc: 'AÇIKLAMA', thQty: 'MİKTAR', thPu: 'BİRİM', thTotal: 'TUTAR',
        totalHt: 'Ara toplam', vat: (rate) => 'KDV %' + rate, totalTtc: 'Genel toplam',
        franchiseNote: 'KDV uygulanmaz.',
        currency: '€', emptyDesc: '—',
      },
    },
  },

  // ════════ CV / Curriculum vitæ ════════
  cv: {
    fr: {
      meta: { title: 'CV' },
      fields: {
        nom: 'Prénom et nom', titre: 'Titre / poste recherché', email: 'Email', tel: 'Téléphone', ville: 'Ville',
        accroche: 'Accroche (profil court)', experiences: 'Expériences', formations: 'Formations',
        competences: 'Compétences (séparées par des virgules)', langues: 'Langues',
        poste: 'Poste', entreprise: 'Entreprise', periode: 'Période', desc: 'Description',
        diplome: 'Diplôme', ecole: 'École', annee: 'Année',
        style: 'Style du CV', accent: 'Couleur d’accent',
      },
      ph: { nom: 'Marie Martin', titre: 'Développeuse web', email: 'marie.martin@exemple.fr', tel: '06 12 34 56 78', ville: 'Paris', accroche: 'Développeuse passionnée, 5 ans d’expérience en web…', competences: 'JavaScript, TypeScript, React, Node.js', langues: 'Français (natif), Anglais (courant)', poste: 'Développeuse front-end', entreprise: 'Société X', periode: '2022 – 2024', desc: 'Réalisations, responsabilités…', diplome: 'Master Informatique', ecole: 'Université de Lyon', annee: '2020' },
      addExp: 'Ajouter une expérience', addFor: 'Ajouter une formation',
      styleOpts: [['classique', 'Classique'], ['bandeau', 'Bandeau coloré'], ['colonnes', 'Deux colonnes'], ['minimal', 'Minimaliste'], ['accent', 'Accent couleur']],
      accentOpts: [['#1b3a8f', 'Bleu'], ['#0f6e56', 'Vert'], ['#7a1f2b', 'Bordeaux'], ['#334155', 'Ardoise'], ['#9a3412', 'Cuivre']],
      pdf: { profile: 'Profil', experience: 'Expérience', education: 'Formation', skills: 'Compétences', languages: 'Langues', contact: 'Contact', emptyHead: '—' },
    },
    en: {
      meta: { title: 'RESUME' },
      fields: {
        nom: 'First and last name', titre: 'Title / target role', email: 'Email', tel: 'Phone', ville: 'City',
        accroche: 'Summary (short profile)', experiences: 'Experience', formations: 'Education',
        competences: 'Skills (comma-separated)', langues: 'Languages',
        poste: 'Role', entreprise: 'Company', periode: 'Period', desc: 'Description',
        diplome: 'Degree', ecole: 'School', annee: 'Year',
        style: 'Resume style', accent: 'Accent colour',
      },
      ph: { nom: 'Mary Jones', titre: 'Web developer', email: 'mary.jones@example.com', tel: '+44 7700 900000', ville: 'London', accroche: 'Passionate developer, 5 years of web experience…', competences: 'JavaScript, TypeScript, React, Node.js', langues: 'English (native), French (fluent)', poste: 'Front-end developer', entreprise: 'Company X', periode: '2022 – 2024', desc: 'Achievements, responsibilities…', diplome: 'MSc Computer Science', ecole: 'University of London', annee: '2020' },
      addExp: 'Add an experience', addFor: 'Add an education entry',
      styleOpts: [['classique', 'Classic'], ['bandeau', 'Colored banner'], ['colonnes', 'Two columns'], ['minimal', 'Minimalist'], ['accent', 'Color accent']],
      accentOpts: [['#1b3a8f', 'Blue'], ['#0f6e56', 'Green'], ['#7a1f2b', 'Burgundy'], ['#334155', 'Slate'], ['#9a3412', 'Copper']],
      pdf: { profile: 'Profile', experience: 'Experience', education: 'Education', skills: 'Skills', languages: 'Languages', contact: 'Contact', emptyHead: '—' },
    },
    es: {
      meta: { title: 'CURRÍCULUM' },
      fields: {
        nom: 'Nombre y apellidos', titre: 'Título / puesto buscado', email: 'Correo electrónico', tel: 'Teléfono', ville: 'Ciudad',
        accroche: 'Perfil (resumen breve)', experiences: 'Experiencia', formations: 'Formación',
        competences: 'Competencias (separadas por comas)', langues: 'Idiomas',
        poste: 'Puesto', entreprise: 'Empresa', periode: 'Período', desc: 'Descripción',
        diplome: 'Título', ecole: 'Centro', annee: 'Año',
        style: 'Estilo del CV', accent: 'Color de acento',
      },
      ph: { nom: 'María García', titre: 'Desarrolladora web', email: 'maria.garcia@ejemplo.es', tel: '+34 600 00 00 00', ville: 'Madrid', accroche: 'Desarrolladora apasionada, 5 años de experiencia en web…', competences: 'JavaScript, TypeScript, React, Node.js', langues: 'Español (nativo), Inglés (fluido)', poste: 'Desarrolladora front-end', entreprise: 'Empresa X', periode: '2022 – 2024', desc: 'Logros, responsabilidades…', diplome: 'Máster en Informática', ecole: 'Universidad de Madrid', annee: '2020' },
      addExp: 'Añadir una experiencia', addFor: 'Añadir una formación',
      styleOpts: [['classique', 'Clásico'], ['bandeau', 'Banner de color'], ['colonnes', 'Dos columnas'], ['minimal', 'Minimalista'], ['accent', 'Acento de color']],
      accentOpts: [['#1b3a8f', 'Azul'], ['#0f6e56', 'Verde'], ['#7a1f2b', 'Burdeos'], ['#334155', 'Pizarra'], ['#9a3412', 'Cobre']],
      pdf: { profile: 'Perfil', experience: 'Experiencia', education: 'Formación', skills: 'Competencias', languages: 'Idiomas', contact: 'Contacto', emptyHead: '—' },
    },
    tr: {
      meta: { title: 'ÖZGEÇMİŞ' },
      fields: {
        nom: 'Ad ve soyad', titre: 'Unvan / hedef pozisyon', email: 'E-posta', tel: 'Telefon', ville: 'Şehir',
        accroche: 'Özet (kısa profil)', experiences: 'Deneyim', formations: 'Eğitim',
        competences: 'Yetenekler (virgülle ayrılmış)', langues: 'Diller',
        poste: 'Pozisyon', entreprise: 'Şirket', periode: 'Dönem', desc: 'Açıklama',
        diplome: 'Derece', ecole: 'Okul', annee: 'Yıl',
        style: 'CV stili', accent: 'Vurgu rengi',
      },
      ph: { nom: 'Ayşe Demir', titre: 'Web geliştirici', email: 'ayse.demir@ornek.com', tel: '+90 555 000 00 00', ville: 'İstanbul', accroche: 'Tutkulu geliştirici, 5 yıllık web deneyimi…', competences: 'JavaScript, TypeScript, React, Node.js', langues: 'Türkçe (ana dil), İngilizce (akıcı)', poste: 'Ön yüz geliştirici', entreprise: 'X Şirketi', periode: '2022 – 2024', desc: 'Başarılar, sorumluluklar…', diplome: 'Bilgisayar Mühendisliği Yüksek Lisans', ecole: 'İstanbul Üniversitesi', annee: '2020' },
      addExp: 'Deneyim ekle', addFor: 'Eğitim ekle',
      styleOpts: [['classique', 'Klasik'], ['bandeau', 'Renkli başlık'], ['colonnes', 'İki sütun'], ['minimal', 'Sade'], ['accent', 'Renk vurgusu']],
      accentOpts: [['#1b3a8f', 'Mavi'], ['#0f6e56', 'Yeşil'], ['#7a1f2b', 'Bordo'], ['#334155', 'Antrasit'], ['#9a3412', 'Bakır']],
      pdf: { profile: 'Profil', experience: 'Deneyim', education: 'Eğitim', skills: 'Yetenekler', languages: 'Diller', contact: 'İletişim', emptyHead: '—' },
    },
  },
};

// Récupère le bloc i18n d'un document pour une locale, avec repli fr.
const docT = (id, L) => (I18N[id] && I18N[id][L]) || I18N[id].fr;

// ════════════════════ Registre des modèles (structure + build) ════════════════════
// Chaque build(v, ctx) reçoit ctx = { L, t, pdf, font, bold, ink, soft, rgb, doc } pour rester localisé.
const DOCS = {
  // ── Quittance de loyer ──
  quittance: {
    fields: [
      { key: 'bailleur', type: 'text', required: true },
      { key: 'adresseBailleur', type: 'text' },
      { key: 'locataire', type: 'text', required: true },
      { key: 'adresseLogement', type: 'text', required: true },
      { key: 'mois', type: 'text', required: true },
      { key: 'loyer', type: 'number', required: true, half: true },
      { key: 'charges', type: 'number', half: true },
      { key: 'datePaiement', type: 'date', required: true, half: true },
      { key: 'lieu', type: 'text', required: true, half: true },
      { key: 'date', type: 'date', required: true, default: todayISO(), half: true },
    ],
    total: (v, t, L) => ({ label: t.total, value: fmtEur(money(v.loyer) + money(v.charges), L) + ' ' + docT('quittance', L).pdf.currency }),
    async build(v, ctx) {
      const { L, page, font, bold, ink, soft, rgb } = ctx;
      const P = docT('quittance', L).pdf;
      const cur = P.currency;
      const M = 56;                 // marge
      const W = 595 - M * 2;        // largeur utile
      let y = 842 - M;              // curseur vertical (haut → bas)

      const text = (s, x, size, f = font, color = ink) => { page.drawText(win(s), { x, y, size, font: f, color }); };
      const wrap = (s, f, size, maxW) => {
        const out = []; let cur = '';
        for (const w of win(s).split(/\s+/)) {
          const tt = cur ? cur + ' ' + w : w;
          if (!cur || f.widthOfTextAtSize(tt, size) <= maxW) cur = tt; else { out.push(cur); cur = w; }
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      };
      const para = (s, size, f = font, color = ink, lh = 1.45) => {
        for (const ln of wrap(s, f, size, W)) { text(ln, M, size, f, color); y -= size * lh; }
      };

      const loyer = money(v.loyer), charges = money(v.charges), tot = loyer + charges;

      // En-tête
      text(docT('quittance', L).meta.title, M, 22, bold);
      y -= 30;
      text(P.monthOf(v.mois || ''), M, 13, font, soft);
      y -= 30;

      // Corps — paragraphe principal
      const corps = P.body(
        (v.bailleur || '').trim(), (v.adresseBailleur || '').trim(), (v.adresseLogement || '').trim(),
        (v.locataire || '').trim(), fmtEur(tot, L), (v.mois || '').trim(),
      );
      para(corps, 12);
      y -= 12;

      // Détail des montants
      const lineH = 20;
      text(P.rentLabel, M, 12, font, soft);
      text(fmtEur(loyer, L) + ' ' + cur, M + 220, 12, font, ink);
      y -= lineH;
      text(P.chargesLabel, M, 12, font, soft);
      text(fmtEur(charges, L) + ' ' + cur, M + 220, 12, font, ink);
      y -= 12;
      page.drawLine({ start: { x: M, y: y + 6 }, end: { x: M + 300, y: y + 6 }, thickness: 0.75, color: soft });
      y -= 14;
      text(P.totalLabel, M, 13, bold, ink);
      text(fmtEur(tot, L) + ' ' + cur, M + 220, 13, bold, ink);
      y -= 28;

      // Paiement reçu le …
      text(P.paidOn(fmtDate(v.datePaiement, L)), M, 12, font, ink);
      y -= 40;

      // Fait à … le …
      text(P.madeAt((v.lieu || '').trim(), fmtDate(v.date, L)), M, 12, font, ink);
      y -= 46;

      // Signature
      text(P.signature, M, 11, font, soft);
      y -= 6;
      page.drawLine({ start: { x: M, y: y - 2 }, end: { x: M + 200, y: y - 2 }, thickness: 0.75, color: soft });

      // Mention en pied de page
      let fy = M; // depuis le bas
      const noteLines = wrap(P.note, font, 9, W);
      for (let i = noteLines.length - 1; i >= 0; i--) {
        page.drawText(noteLines[i], { x: M, y: fy, size: 9, font, color: soft });
        fy += 12;
      }

      if (!v.nowm) page.drawText(win(WM.quittance[L] || WM.quittance.fr), { x: M, y: 26, size: 8.5, font, color: soft });
      return await ctx.save();
    },
  },

  // ── Attestation sur l'honneur ──
  attestation: {
    fields: [
      { key: 'civilite', type: 'select', optionsKey: 'civilite', half: true },
      { key: 'nom', type: 'text', required: true, half: true },
      { key: 'naissance', type: 'date', required: true, half: true },
      { key: 'lieuNaissance', type: 'text', required: true, half: true },
      { key: 'adresse', type: 'text', required: true },
      { key: 'objet', type: 'textarea', required: true, examples: true },
      { key: 'lieu', type: 'text', required: true, half: true },
      { key: 'date', type: 'date', required: true, default: todayISO(), half: true },
    ],
    async build(v, ctx) {
      const { L, page, font, bold, ink, soft } = ctx;
      const P = docT('attestation', L).pdf;
      const M = 56, W = 595 - M * 2;
      let y = 842 - M;
      const text = (s, x, size, f = font, color = ink) => { page.drawText(win(s), { x, y, size, font: f, color }); };
      const wrap = (s, f, size, maxW) => {
        const out = []; let cur = '';
        for (const w of win(s).split(/\s+/)) {
          const tt = cur ? cur + ' ' + w : w;
          if (!cur || f.widthOfTextAtSize(tt, size) <= maxW) cur = tt; else { out.push(cur); cur = w; }
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      };
      const para = (s, size, f = font, color = ink, lh = 1.5) => {
        for (const ln of wrap(s, f, size, W)) { text(ln, M, size, f, color); y -= size * lh; }
      };

      text(docT('attestation', L).meta.title, M, 21, bold);
      y -= 48;

      const civ = String(v.civilite || '').trim();
      const nom = String(v.nom || '').trim();
      const objet = String(v.objet || '').trim().replace(/\s+$/g, '');
      const corps = P.body(
        civ, nom, fmtDate(v.naissance, L), String(v.lieuNaissance || '').trim(),
        String(v.adresse || '').trim(), objet, /[.!?]$/.test(objet),
      );
      para(corps, 12);
      y -= 14;
      para(P.forWhatever, 12);
      y -= 22;

      text(P.madeAt(String(v.lieu || '').trim(), fmtDate(v.date, L)), M, 12, font, ink);
      y -= 46;

      // Signature, alignée à droite (usage courant pour une attestation).
      text(P.signature, M + W - 180, 11, font, soft);
      y -= 8;
      page.drawLine({ start: { x: M + W - 180, y: y - 2 }, end: { x: M + W, y: y - 2 }, thickness: 0.75, color: soft });

      // Mention en pied de page (FR : art. 441-7 du Code pénal ; en/es/tr : mention neutre).
      let fy = M;
      const noteLines = wrap(P.note, font, 9, W);
      for (let i = noteLines.length - 1; i >= 0; i--) { page.drawText(noteLines[i], { x: M, y: fy, size: 9, font, color: soft }); fy += 12; }

      if (!v.nowm) page.drawText(win(WM.attestation[L] || WM.attestation.fr), { x: M, y: 26, size: 8.5, font, color: soft });
      return await ctx.save();
    },
  },

  // ── Facture / Devis ──
  facture: {
    fields: [
      { key: 'emetteurNom', type: 'text', required: true },
      { key: 'emetteurAdresse', type: 'text' },
      { key: 'emetteurSiret', type: 'text', half: true },
      { key: 'clientNom', type: 'text', required: true, half: true },
      { key: 'clientAdresse', type: 'text' },
      { key: 'numero', type: 'text', required: true, half: true },
      { key: 'date', type: 'date', required: true, default: todayISO(), half: true },
      { key: 'lignes', type: 'group', min: 1, addKey: 'addLine', item: [
        { key: 'desc', type: 'text' },
        { key: 'qte', type: 'number', half: true },
        { key: 'pu', type: 'number', half: true },
      ] },
      { key: 'tva', type: 'number', default: '20', half: true },
      { key: 'franchise', type: 'checkbox' },
    ],
    total: (v, t, L) => {
      const ht = (v.lignes || []).reduce((s, l) => s + money(l.qte) * money(l.pu), 0);
      const tva = v.franchise ? 0 : ht * money(v.tva) / 100;
      return { label: t.total, value: fmtEur(ht + tva, L) + ' ' + docT('facture', L).pdf.currency };
    },
    filename: (v) => 'facture-' + slug(v.numero),
    async build(v, ctx) {
      const { L, page, font, bold, ink, soft, rgb } = ctx;
      const P = docT('facture', L).pdf;
      const cur = P.currency;
      const rule = rgb(0.82, 0.79, 0.74);
      const M = 48, W = 595 - M * 2;
      let y = 842 - M;
      const at = (s, x, yy, size, f = font, color = ink) => page.drawText(win(s), { x, y: yy, size, font: f, color });
      const rightAt = (s, xRight, yy, size, f = font, color = ink) => { const t = win(s); page.drawText(t, { x: xRight - f.widthOfTextAtSize(t, size), y: yy, size, font: f, color }); };
      const wrap = (s, f, size, maxW) => {
        const out = []; let cur = '';
        for (const w of win(s).split(/\s+/)) {
          const tt = cur ? cur + ' ' + w : w;
          if (!cur || f.widthOfTextAtSize(tt, size) <= maxW) cur = tt; else { out.push(cur); cur = w; }
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      };

      // En-tête : « FACTURE » + N° + date.
      at(P.invoiceWord, M, y, 24, bold);
      rightAt(P.numberPrefix + String(v.numero || '').trim(), M + W, y, 12, bold);
      rightAt(P.datePrefix + fmtDate(v.date, L), M + W, y - 18, 11, font, soft);
      y -= 52;

      // Blocs Émetteur (gauche) / Facturé à (droite).
      const colR = M + W / 2 + 10;
      let yL = y, yR = y;
      at(P.fromLabel, M, yL, 9, bold, soft); yL -= 16;
      at(String(v.emetteurNom || '').trim(), M, yL, 12, bold); yL -= 15;
      for (const ln of wrap(String(v.emetteurAdresse || '').trim(), font, 10, W / 2 - 20)) { if (!ln) break; at(ln, M, yL, 10, font, soft); yL -= 13; }
      if (String(v.emetteurSiret || '').trim()) { at(P.siretPrefix + v.emetteurSiret.trim(), M, yL, 10, font, soft); yL -= 13; }
      at(P.toLabel, colR, yR, 9, bold, soft); yR -= 16;
      at(String(v.clientNom || '').trim(), colR, yR, 12, bold); yR -= 15;
      for (const ln of wrap(String(v.clientAdresse || '').trim(), font, 10, W / 2 - 20)) { if (!ln) break; at(ln, colR, yR, 10, font, soft); yR -= 13; }
      y = Math.min(yL, yR) - 22;

      // Tableau : Description | Qté | PU HT | Total HT.
      const xDesc = M, xQte = M + W - 230, xPu = M + W - 130, xTot = M + W; // bornes droites pour les colonnes nombres
      const headY = y;
      page.drawRectangle({ x: M, y: headY - 6, width: W, height: 22, color: rgb(0.97, 0.95, 0.91) });
      at(P.thDesc, xDesc + 6, headY, 9, bold, soft);
      rightAt(P.thQty, xQte + 30, headY, 9, bold, soft);
      rightAt(P.thPu, xPu + 30, headY, 9, bold, soft);
      rightAt(P.thTotal, xTot - 6, headY, 9, bold, soft);
      y = headY - 16;
      page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.75, color: rule });
      y -= 18;

      let ht = 0;
      for (const l of (v.lignes || [])) {
        const q = money(l.qte), pu = money(l.pu), lt = q * pu; ht += lt;
        const descLines = wrap(String(l.desc || '').trim() || P.emptyDesc, font, 10.5, xQte - xDesc - 12);
        at(descLines[0], xDesc + 6, y, 10.5, font, ink);
        rightAt(fmtNum(q, L), xQte + 30, y, 10.5);
        rightAt(fmtEur(pu, L), xPu + 30, y, 10.5);
        rightAt(fmtEur(lt, L) + ' ' + cur, xTot - 6, y, 10.5);
        y -= 15;
        for (let i = 1; i < descLines.length; i++) { at(descLines[i], xDesc + 6, y, 10.5, font, ink); y -= 14; }
        page.drawLine({ start: { x: M, y: y + 4 }, end: { x: M + W, y: y + 4 }, thickness: 0.5, color: rgb(0.9, 0.88, 0.84) });
        y -= 8;
      }

      // Totaux (alignés à droite).
      const tva = v.franchise ? 0 : ht * money(v.tva) / 100;
      const ttc = ht + tva;
      y -= 6;
      const lx = M + W - 240;
      rightAt(P.totalHt, lx + 120, y, 11, font, soft); rightAt(fmtEur(ht, L) + ' ' + cur, xTot - 6, y, 11); y -= 18;
      rightAt(P.vat(v.franchise ? '0' : fmtNum(money(v.tva), L)), lx + 120, y, 11, font, soft); rightAt(fmtEur(tva, L) + ' ' + cur, xTot - 6, y, 11); y -= 8;
      page.drawLine({ start: { x: lx, y }, end: { x: M + W, y }, thickness: 0.75, color: rule }); y -= 18;
      rightAt(P.totalTtc, lx + 120, y, 13, bold); rightAt(fmtEur(ttc, L) + ' ' + cur, xTot - 6, y, 13, bold); y -= 26;

      if (v.franchise) { at(P.franchiseNote, M, y, 9.5, font, soft); y -= 16; }

      // Pied de page.
      if (!v.nowm) page.drawText(win(WM.facture[L] || WM.facture.fr), { x: M, y: M - 6, size: 9, font, color: soft });

      return await ctx.save();
    },
  },

  // ── CV / Curriculum vitæ (5 styles : classique, bandeau, deux colonnes, minimaliste, accent) ──
  cv: {
    fields: [
      { key: 'style', type: 'select', optionsKey: 'styleOpts', default: 'classique', half: true },
      { key: 'accent', type: 'select', optionsKey: 'accentOpts', default: '#1b3a8f', half: true },
      { key: 'nom', type: 'text', required: true },
      { key: 'titre', type: 'text' },
      { key: 'email', type: 'text', half: true },
      { key: 'tel', type: 'text', half: true },
      { key: 'ville', type: 'text', half: true },
      { key: 'accroche', type: 'textarea' },
      { key: 'experiences', type: 'group', addKey: 'addExp', item: [
        { key: 'poste', type: 'text', half: true },
        { key: 'entreprise', type: 'text', half: true },
        { key: 'periode', type: 'text', half: true },
        { key: 'desc', type: 'textarea' },
      ] },
      { key: 'formations', type: 'group', addKey: 'addFor', item: [
        { key: 'diplome', type: 'text', half: true },
        { key: 'ecole', type: 'text', half: true },
        { key: 'annee', type: 'text', half: true },
      ] },
      { key: 'competences', type: 'textarea' },
      { key: 'langues', type: 'text' },
    ],
    filename: (v) => 'cv-' + slug(v.nom),
    multipage: true,
    async build(v, ctx) {
      const { L, doc, font, bold, ink, soft, rgb } = ctx;
      const P = docT('cv', L).pdf;
      const PW = 595, PH = 842;
      const STYLES = ['classique', 'bandeau', 'colonnes', 'minimal', 'accent'];
      const style = STYLES.includes(v.style) ? v.style : 'classique';
      const hex = /^#[0-9a-fA-F]{6}$/.test(v.accent || '') ? v.accent : '#1b3a8f';
      const acc = rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
      const white = rgb(1, 1, 1), rule = rgb(0.8, 0.77, 0.72), tint = rgb(0.949, 0.953, 0.961), lightOnAcc = rgb(0.9, 0.92, 0.98);
      const upper = (s) => (L === 'tr' ? String(s).toLocaleUpperCase('tr-TR') : String(s).toUpperCase());
      const W2 = (s) => win(String(s == null ? '' : s));
      const wm = v.nowm ? '' : (WM.cv[L] || WM.cv.fr);

      // Données communes à tous les styles.
      const name = String(v.nom || '').trim();
      const title = String(v.titre || '').trim();
      const contact = [v.email, v.tel, v.ville].map((s) => String(s || '').trim()).filter(Boolean);
      const accroche = String(v.accroche || '').trim();
      const exps = (v.experiences || []).filter((e) => Object.values(e).some((x) => String(x || '').trim()));
      const fms = (v.formations || []).filter((f) => Object.values(f).some((x) => String(x || '').trim()));
      const comps = String(v.competences || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
      const langs = String(v.langues || '').trim();
      const headOf = (a, b) => [String(a || '').trim(), String(b || '').trim()].filter(Boolean).join(' — ');
      const wrap = (s, f, size, maxW) => {
        const out = []; let cur = '';
        for (const w of W2(s).split(/\s+/)) {
          const tt = cur ? cur + ' ' + w : w;
          if (!cur || f.widthOfTextAtSize(tt, size) <= maxW) cur = tt; else { out.push(cur); cur = w; }
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      };

      // ════ Styles une colonne : classique / bandeau / minimal / accent ════
      if (style !== 'colonnes') {
        const M = 54, bandH = 122, band = style === 'bandeau';
        const Lx = style === 'accent' ? M + 14 : M, W = PW - Lx - M, BOT = 50;
        let page = doc.addPage([PW, PH]);
        const sideBar = () => { if (style === 'accent') page.drawRectangle({ x: M, y: 0, width: 4, height: PH, color: acc }); };
        let y = PH - 58;
        const ensure = (need) => { if (y - need < BOT) { page = doc.addPage([PW, PH]); y = PH - 56; sideBar(); } };
        const draw = (s, x, size, f, color) => page.drawText(W2(s), { x, y, size, font: f, color });
        const rightOf = (s, size, f, color) => { const t = W2(s); page.drawText(t, { x: Lx + W - f.widthOfTextAtSize(t, size), y, size, font: f, color }); };
        const para = (s, size, f, color, x = Lx, maxW = W) => { for (const ln of wrap(s, f, size, maxW)) { ensure(size * 1.4); page.drawText(ln, { x, y, size, font: f, color }); y -= size * 1.4; } };

        if (band) {
          page.drawRectangle({ x: 0, y: PH - bandH, width: PW, height: bandH, color: acc });
          page.drawText(W2(name), { x: M, y: PH - 58, size: 25, font: bold, color: white });
          let hy = PH - 82;
          if (title) { page.drawText(W2(title), { x: M, y: hy, size: 12.5, font, color: lightOnAcc }); hy -= 17; }
          if (contact.length) page.drawText(W2(contact.join('   ·   ')), { x: M, y: hy, size: 10, font, color: lightOnAcc });
          y = PH - bandH - 30;
        } else {
          sideBar();
          draw(name, Lx, style === 'minimal' ? 23 : 25, bold, style === 'accent' ? acc : ink); y -= style === 'minimal' ? 26 : 29;
          if (title) { draw(title, Lx, 13, font, soft); y -= 18; }
          if (contact.length) { draw(contact.join('   ·   '), Lx, 10.5, font, soft); y -= 14; }
        }

        const section = (label) => {
          ensure(40); y -= style === 'minimal' ? 16 : 11;
          if (style === 'minimal') { draw(upper(label), Lx, 9.5, bold, soft); y -= 15; }
          else if (style === 'classique') {
            draw(upper(label), Lx, 12, bold, ink); y -= 6;
            page.drawLine({ start: { x: Lx, y }, end: { x: Lx + W, y }, thickness: 1, color: rule }); y -= 16;
          } else { // bandeau / accent : titre coloré + court filet
            draw(upper(label), Lx, 12, bold, acc); y -= 6;
            page.drawLine({ start: { x: Lx, y }, end: { x: Lx + 36, y }, thickness: 2, color: acc }); y -= 16;
          }
        };

        if (accroche) { section(P.profile); para(accroche, 10.5, font, ink); }
        if (exps.length) {
          section(P.experience);
          for (const e of exps) {
            ensure(30);
            const per = String(e.periode || '').trim();
            const dw = per ? font.widthOfTextAtSize(W2(per), 10) + 14 : 0;
            if (per) rightOf(per, 10, font, soft);
            for (const ln of wrap(headOf(e.poste, e.entreprise) || P.emptyHead, bold, 11.5, W - dw)) { page.drawText(ln, { x: Lx, y, size: 11.5, font: bold, color: ink }); y -= 16; }
            if (String(e.desc || '').trim()) para(e.desc.trim(), 10.5, font, ink);
            y -= 8;
          }
        }
        if (fms.length) {
          section(P.education);
          for (const f of fms) {
            ensure(20);
            const an = String(f.annee || '').trim();
            const dw = an ? font.widthOfTextAtSize(W2(an), 10) + 14 : 0;
            if (an) rightOf(an, 10, font, soft);
            for (const ln of wrap(headOf(f.diplome, f.ecole) || P.emptyHead, bold, 11, W - dw)) { page.drawText(ln, { x: Lx, y, size: 11, font: bold, color: ink }); y -= 16; }
            y -= 2;
          }
        }
        if (comps.length) { section(P.skills); para(comps.join('   ·   '), 10.5, font, ink); }
        if (langs) { section(P.languages); para(langs, 10.5, font, ink); }
        if (wm) page.drawText(W2(wm), { x: Lx, y: 26, size: 8.5, font, color: soft });
        return await doc.save();
      }

      // ════ Style deux colonnes : barre latérale (contact/compétences/langues) + colonne principale ════
      const M = 42, sideW = 176, gap = 26, sideX = M, sideTW = sideW - 16;
      const mainX = M + sideW + gap, mainW = PW - mainX - M, TOPY = PH - 52, BOTY = 46;
      let page = doc.addPage([PW, PH]);
      const paintSide = (pg) => pg.drawRectangle({ x: 0, y: 0, width: M + sideW, height: PH, color: tint });
      paintSide(page);
      const firstPage = page;

      let ym = TOPY;
      const mEnsure = (need) => { if (ym - need < BOTY) { page = doc.addPage([PW, PH]); paintSide(page); ym = TOPY; } };
      page.drawText(W2(name), { x: mainX, y: ym, size: 23, font: bold, color: ink }); ym -= 25;
      if (title) { page.drawText(W2(title), { x: mainX, y: ym, size: 12.5, font, color: acc }); ym -= 20; } else { ym -= 4; }
      const mSection = (label) => {
        mEnsure(34); ym -= 8;
        page.drawText(W2(upper(label)), { x: mainX, y: ym, size: 11.5, font: bold, color: acc }); ym -= 5;
        page.drawLine({ start: { x: mainX, y: ym }, end: { x: mainX + 34, y: ym }, thickness: 2, color: acc }); ym -= 15;
      };
      const mPara = (s, size, f, color) => { for (const ln of wrap(s, f, size, mainW)) { mEnsure(size * 1.4); page.drawText(ln, { x: mainX, y: ym, size, font: f, color }); ym -= size * 1.4; } };
      if (accroche) { mSection(P.profile); mPara(accroche, 10.5, font, ink); }
      if (exps.length) {
        mSection(P.experience);
        for (const e of exps) {
          mEnsure(30);
          for (const ln of wrap(headOf(e.poste, e.entreprise) || P.emptyHead, bold, 11, mainW)) { mEnsure(14); page.drawText(ln, { x: mainX, y: ym, size: 11, font: bold, color: ink }); ym -= 14; }
          const per = String(e.periode || '').trim(); if (per) { page.drawText(W2(per), { x: mainX, y: ym, size: 9.5, font, color: soft }); ym -= 13; }
          if (String(e.desc || '').trim()) mPara(e.desc.trim(), 10.5, font, ink);
          ym -= 7;
        }
      }
      if (fms.length) {
        mSection(P.education);
        for (const f of fms) {
          mEnsure(30);
          for (const ln of wrap(headOf(f.diplome, f.ecole) || P.emptyHead, bold, 11, mainW)) { mEnsure(14); page.drawText(ln, { x: mainX, y: ym, size: 11, font: bold, color: ink }); ym -= 14; }
          const an = String(f.annee || '').trim(); if (an) { page.drawText(W2(an), { x: mainX, y: ym, size: 9.5, font, color: soft }); ym -= 13; }
          ym -= 5;
        }
      }
      if (wm) page.drawText(W2(wm), { x: mainX, y: 26, size: 8.5, font, color: soft });

      // Barre latérale (page 1 uniquement).
      let ys = TOPY;
      const sSection = (label) => { ys -= 10; firstPage.drawText(W2(upper(label)), { x: sideX, y: ys, size: 10.5, font: bold, color: acc }); ys -= 5; firstPage.drawLine({ start: { x: sideX, y: ys }, end: { x: sideX + 28, y: ys }, thickness: 1.5, color: acc }); ys -= 13; };
      const sText = (s, size, f, color) => { for (const ln of wrap(s, f, size, sideTW)) { firstPage.drawText(ln, { x: sideX, y: ys, size, font: f, color }); ys -= size * 1.35; } };
      if (contact.length) { sSection(P.contact || 'Contact'); for (const c of contact) sText(c, 9.5, font, ink); }
      if (comps.length) { sSection(P.skills); for (const c of comps) sText('·  ' + c, 9.5, font, ink); }
      if (langs) { sSection(P.languages); sText(langs, 9.5, font, ink); }
      return await doc.save();
    },
  },
};

// ════════════════════ Montage générique ════════════════════
export function mountDoc(view, id, opts = {}) {
  const def = DOCS[id];
  if (!def) { view.innerHTML = '<p class="text-vermillon font-bold">Modèle inconnu.</p>'; return; }
  // Locale effective : si le document ne fournit pas la langue, on retombe sur fr.
  const wanted = (opts.locale && I18N[id] && I18N[id][opts.locale]) ? opts.locale : 'fr';
  const T = docT(id, wanted);          // bloc i18n du document
  const u = UI[wanted] || UI.fr;       // chaînes UI partagées
  const L = wanted;

  const root = el('div', 'dg-root');
  if (opts.rtl) root.dir = 'rtl';
  root.setAttribute('data-tool', 'doc-' + id);

  const form = el('div', 'dg-form');
  const inputs = [];   // champs scalaires de premier niveau : { field, inp }
  const groups = [];   // champs répétables : { field, rows: [{ subKey: inputEl }], container, render }
  let onChange = () => {};   // (re)câblé après définition de refresh()

  // Libellé localisé d'un champ (repli sur la clé).
  const labelOf = (field) => (T.fields && T.fields[field.key]) || field.key;
  // Placeholder localisé éventuel.
  const phOf = (field) => (T.ph && T.ph[field.key]);

  // Construit un champ scalaire labellisé (<div.dg-field>) ; renvoie { wrap, inp }.
  const makeInput = (field, inId, aria, labelText, phText, examplesList) => {
    const lbl = labelText != null ? labelText : labelOf(field);
    const ariaLbl = aria || lbl;
    const wrap = el('div', 'dg-field' + (field.half ? ' dg-half' : ''));
    const lab = el('label', 'dg-label', esc(lbl) + (field.required ? ' <span class="dg-req" aria-hidden="true">*</span>' : ''));
    lab.htmlFor = inId;
    let inp;
    if (field.type === 'textarea') {
      inp = el('textarea', 'dg-in dg-area');
    } else if (field.type === 'select') {
      inp = el('select', 'dg-in dg-select');
      const optionList = (field.optionsKey && T[field.optionsKey]) || I18N[id].fr[field.optionsKey] || [];
      for (const opt of optionList) {
        const o = el('option'); o.value = opt[0]; o.textContent = opt[1]; inp.appendChild(o);
      }
    } else if (field.type === 'checkbox') {
      inp = el('input'); inp.type = 'checkbox'; inp.className = 'dg-check';
    } else {
      inp = el('input', 'dg-in');
      if (field.type === 'date') inp.type = 'date';
      else if (field.type === 'number') { inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; }
      else { inp.type = 'text'; inp.autocomplete = 'off'; }
    }
    const ph = phText != null ? phText : phOf(field);
    if (ph != null && field.type !== 'select' && field.type !== 'checkbox') inp.placeholder = ph;
    if (field.default != null) { if (field.type === 'checkbox') inp.checked = !!field.default; else inp.value = field.default; }
    inp.id = inId;
    inp.setAttribute('aria-label', ariaLbl);
    if (field.required) inp.setAttribute('aria-required', 'true');
    inp.addEventListener('input', () => onChange());
    inp.addEventListener('change', () => onChange());
    // Une case à cocher se présente comme [case] + libellé sur une ligne ; sinon label au-dessus.
    if (field.type === 'checkbox') {
      wrap.classList.add('dg-field-check');
      const row = el('label', 'dg-check-row'); row.htmlFor = inId;
      row.appendChild(inp); row.appendChild(el('span', 'dg-check-label', esc(lbl)));
      wrap.appendChild(row);
    } else {
      wrap.appendChild(lab); wrap.appendChild(inp);
      // Exemples cliquables (sous le champ) : aident l'utilisateur à savoir quoi écrire.
      if (examplesList && examplesList.length) {
        const ex = el('div', 'dg-examples');
        ex.appendChild(el('span', 'dg-examples-lab', u.examplesLab));
        examplesList.forEach((sample) => {
          const b = el('button', 'dg-ex');
          b.type = 'button';
          b.textContent = sample.length > 70 ? sample.slice(0, 67) + '…' : sample;
          b.title = sample;
          b.addEventListener('click', () => { inp.value = sample; inp.focus(); onChange(); });
          ex.appendChild(b);
        });
        wrap.appendChild(ex);
      }
    }
    return { wrap, inp };
  };

  def.fields.forEach((field) => {
    // ── Champ répétable (lignes ajoutables/supprimables) ──
    if (field.type === 'group') {
      const groupLabel = labelOf(field);
      const block = el('div', 'dg-group');
      block.appendChild(el('div', 'dg-group-title', esc(groupLabel) + (field.required ? ' <span class="dg-req" aria-hidden="true">*</span>' : '')));
      const list = el('div', 'dg-group-list');
      block.appendChild(list);
      const g = { field, rows: [], list };
      const min = field.min || 0;

      const renumber = () => { g.rows.forEach((r, i) => { if (r.numEl) r.numEl.textContent = '#' + (i + 1); }); };
      const addRow = (preset) => {
        const rowEl = el('div', 'dg-group-row');
        const head = el('div', 'dg-group-row-head');
        const numEl = el('span', 'dg-group-num', '#' + (g.rows.length + 1));
        head.appendChild(numEl);
        const del = el('button', 'dg-group-del', '✕'); del.type = 'button';
        del.setAttribute('aria-label', u.deleteRow);
        head.appendChild(del);
        rowEl.appendChild(head);
        const fieldsWrap = el('div', 'dg-group-fields');
        const row = { numEl, el: rowEl, inputs: {} };
        field.item.forEach((sub, si) => {
          const inId = 'dg-' + id + '-' + field.key + '-' + g.rows.length + '-' + sub.key + '-' + Math.random().toString(36).slice(2, 7);
          const { wrap, inp } = makeInput(sub, inId, groupLabel + ' — ' + labelOf(sub));
          if (preset && preset[sub.key] != null) { if (sub.type === 'checkbox') inp.checked = !!preset[sub.key]; else inp.value = preset[sub.key]; }
          row.inputs[sub.key] = inp;
          fieldsWrap.appendChild(wrap);
        });
        rowEl.appendChild(fieldsWrap);
        del.addEventListener('click', () => {
          if (g.rows.length <= min) return;   // ne descend jamais sous le minimum
          const i = g.rows.indexOf(row);
          if (i >= 0) { g.rows.splice(i, 1); rowEl.remove(); renumber(); onChange(); }
        });
        g.rows.push(row);
        list.appendChild(rowEl);
        return row;
      };
      g.addRow = addRow;

      const addLabel = (field.addKey && T[field.addKey]) || I18N[id].fr[field.addKey] || '+';
      const addBtn = el('button', 'dg-group-add', '+ ' + addLabel);
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => { addRow(); renumber(); onChange(); });
      block.appendChild(addBtn);

      for (let i = 0; i < Math.max(min, 1); i++) addRow();   // au moins une ligne visible
      renumber();
      groups.push(g);
      form.appendChild(block);
      return;
    }

    // ── Champ scalaire classique ──
    const examplesList = field.examples ? T.examples : null;
    const { wrap, inp } = makeInput(field, 'dg-' + id + '-' + field.key, null, null, null, examplesList);
    form.appendChild(wrap);
    inputs.push({ field, inp });
  });

  // Case « retirer la mention pourlepeuple.fr » — sur tous les modèles (sauf def.watermark===false).
  if (def.watermark !== false) {
    const wmField = { key: 'nowm', type: 'checkbox' };
    const { wrap: wmWrap, inp: wmInp } = makeInput(wmField, 'dg-' + id + '-nowm', null, u.nowm);
    form.appendChild(wmWrap);
    inputs.push({ field: wmField, inp: wmInp });
  }
  root.appendChild(form);

  // Total en direct (si le modèle en définit un).
  let totalBox = null;
  if (def.total) {
    totalBox = el('div', 'dg-total');
    root.appendChild(totalBox);
  }

  // Barre d'action : bouton de téléchargement + état.
  const actions = el('div', 'dg-actions');
  const btn = el('button', 'dg-btn', u.download);
  btn.type = 'button';
  const status = el('span', 'dg-status', '');
  actions.appendChild(btn); actions.appendChild(status);
  root.appendChild(actions);

  root.appendChild(el('div', 'dg-note', `${SHIELD}<span>${esc(u.privacy)}</span>`));

  const fieldVal = (field, inp) => (field.type === 'checkbox' ? !!inp.checked : inp.value);
  const values = () => {
    const v = {};
    for (const { field, inp } of inputs) v[field.key] = fieldVal(field, inp);
    for (const g of groups) {
      v[g.field.key] = g.rows.map((r) => {
        const o = {};
        for (const sub of g.field.item) o[sub.key] = fieldVal(sub, r.inputs[sub.key]);
        return o;
      });
    }
    return v;
  };
  // Requis : champs scalaires non vides + chaque groupe atteint son minimum de lignes.
  const requiredOk = () =>
    inputs.every(({ field, inp }) => !field.required || (field.type === 'checkbox' ? true : String(inp.value).trim() !== '')) &&
    groups.every((g) => g.rows.length >= (g.field.min || 0));

  const refresh = () => {
    const v = values();
    if (totalBox && def.total) {
      const t = def.total(v, T, L);
      totalBox.innerHTML = `<span class="dg-total-label">${esc(t.label)}</span><span class="dg-total-val">${esc(t.value)}</span>`;
    }
    btn.disabled = !requiredOk();
  };
  onChange = refresh;   // les inputs (scalaires + lignes de groupe) déclenchent refresh()

  let busy = false;
  btn.addEventListener('click', async () => {
    if (busy || !requiredOk()) return;
    busy = true; btn.disabled = true; status.textContent = u.generating; status.className = 'dg-status';
    try {
      const v = values();
      const bytes = await buildPdf(def, id, v, L);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const name = def.filename ? def.filename(v) : (id === 'quittance' ? 'quittance-' + slug(v.mois) : slug(T.meta.title));
      a.download = (name || slug(T.meta.title)) + '.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      status.textContent = u.done;
    } catch (e) {
      status.textContent = u.error;
      status.className = 'dg-status dg-status-err';
    } finally {
      busy = false; refresh();
    }
  });

  refresh();

  view.innerHTML = '';
  view.appendChild(root);
  const first = root.querySelector('.dg-in');
  if (first) first.focus();
}

// Construit le PDF d'un document : crée le doc, prépare les polices (Helvetica ou TTF turc),
// délègue le dessin à def.build(v, ctx). Centralisé pour partager la logique de police/locale.
async function buildPdf(def, id, v, L) {
  const { PDFDocument, StandardFonts, rgb } = await import('/vendor/pdf-lib/pdf-lib.esm.min.js');
  const doc = await PDFDocument.create();
  const { font, bold } = await makeFonts(doc, L, StandardFonts);
  const ink = rgb(0.09, 0.075, 0.055);
  const soft = rgb(0.36, 0.34, 0.31);
  const ctx = { L, doc, font, bold, ink, soft, rgb, save: () => doc.save() };
  // Les modèles mono-page ajoutent leur page ici ; le CV gère ses propres pages (multipage).
  if (!def.multipage) ctx.page = doc.addPage([595, 842]); // A4 portrait (pt)
  return await def.build(v, ctx);
}

// Exports pour tests unitaires Node (fonctions pures).
export const _internals = { money, fmtEur, fmtNum, fmtDateFr, fmtDate, slug };
