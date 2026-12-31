// Calculatrices 100 % navigateur (aucun appel serveur). Widget INLINE monté dans #view.
// Framework : un registre CALCS[id] = { blocks, i18n }, monté par mountCalc().
//
// Modèle générique (étend le 1er outil « percent » sans casser son test) :
//   CALCS[id] = {
//     blocks: [ { fields:[{key,type,ph?,opts?,default?}], calc(v), out(v,res,L,T) } ],
//     i18n: { [locale]: { note, blocks:[ { q, labels:{key:…}, optLabels?:{val:…}, T:{…} } ] } },
//   }
//   - fields[].type : 'number' | 'date' | 'select' | 'text'
//   - calc(v) : langue-agnostique ; v = valeurs parsées par key (number via num(), date via Date,
//               select/text = string brute). Retourne le résultat (number/objet) ou null si invalide.
//   - out(v,res,L,T) : HTML du résultat ; L=locale (pour fmt), T=chaînes localisées du bloc.
// Ajouter une calculatrice = ajouter une entrée dans CALCS (+ l'outil dans tools.ts/i18n + EDITOR_TOOLS).

const INTL = { fr: 'fr-FR', en: 'en-US', es: 'es-ES', ar: 'ar', zh: 'zh-CN', tr: 'tr-TR' };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

// Parse un nombre en acceptant la virgule OU le point comme séparateur décimal + espaces (séparateurs de milliers).
function num(v) {
  if (v == null) return NaN;
  const s = String(v).trim().replace(/\s| /g, '').replace(',', '.');
  if (s === '' || s === '-' || s === '.') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
function fmt(n, locale) {
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(INTL[locale] || 'fr-FR', { maximumFractionDigits: 4 }).format(n);
}
// Variante à décimales fixes (montants, etc.).
function fmtN(n, locale, dec) {
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(INTL[locale] || 'fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
}
// Parse une date "YYYY-MM-DD" (valeur native d'un <input type=date>) en Date locale à midi (anti-DST).
function pdate(v) {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v).trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

const SHIELD = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';

// ════════════════════ Helpers de calcul partagés (langue-agnostiques) ════════════════════

// Entier → chiffres romains (1..3999). Retourne null hors plage.
function toRoman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return null;
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '', r = n;
  for (const [val, sym] of map) { while (r >= val) { out += sym; r -= val; } }
  return out;
}
// Chiffres romains → entier (strict, insensible à la casse). Retourne null si invalide.
function fromRoman(s) {
  const str = String(s || '').trim().toUpperCase();
  if (!str || !/^[MDCLXVI]+$/.test(str)) return null;
  const val = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < str.length; i++) {
    const cur = val[str[i]], next = val[str[i + 1]];
    if (next && cur < next) total -= cur; else total += cur;
  }
  // Validation stricte : le ré-encodage doit redonner la chaîne d'origine (rejette IIII, VX, etc.).
  if (total < 1 || total > 3999 || toRoman(total) !== str) return null;
  return total;
}

// Nombre → lettres. Algorithmes par langue (fr/en/es uniquement).
const TOWORDS = {
  fr(n) {
    if (n === 0) return 'zéro';
    const u = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
    // Groupe 0..999 ; `scaleNext` = vrai si un mot (mille/million/…) suit (accord de vingt/cent).
    function trio(x, scaleNext) {
      if (x === 0) return '';
      let out = '';
      const c = Math.floor(x / 100), rest = x % 100;
      if (c > 0) {
        out += (c > 1 ? u[c] + ' ' : '') + 'cent';
        if (c > 1 && rest === 0 && !scaleNext) out += 's'; // deux cents, mais deux cent un / deux cent mille
        if (rest > 0) out += ' ';
      }
      if (rest > 0) out += tens(rest, scaleNext);
      return out;
    }
    function tens(x, scaleNext) {
      if (x <= 16) return u[x];
      if (x < 20) return 'dix-' + u[x - 10];
      if (x < 70) {
        const d = Math.floor(x / 10), uni = x % 10;
        const names = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };
        if (uni === 0) return names[d];
        if (uni === 1) return names[d] + ' et un';
        return names[d] + '-' + u[uni];
      }
      if (x < 80) { // 70..79 : soixante-dix…
        const uni = x - 60;
        if (uni === 11) return 'soixante et onze';
        return 'soixante-' + tens(uni, scaleNext);
      }
      // 80..99 : quatre-vingt(s)…
      const uni = x - 80;
      if (uni === 0) return scaleNext ? 'quatre-vingt' : 'quatre-vingts'; // quatre-vingts seul, quatre-vingt mille
      if (uni < 17) return 'quatre-vingt-' + u[uni];
      return 'quatre-vingt-' + tens(uni, scaleNext);
    }
    const scales = [['milliard', 1e9], ['million', 1e6], ['mille', 1e3]];
    let rem = n, parts = [];
    for (const [name, div] of scales) {
      const q = Math.floor(rem / div); rem %= div;
      if (q === 0) continue;
      if (name === 'mille') { parts.push((q === 1 ? '' : trio(q, true) + ' ') + 'mille'); } // mille invariable, « un mille » → « mille »
      else { parts.push(trio(q, true) + ' ' + name + (q > 1 ? 's' : '')); } // million(s)/milliard(s)
    }
    if (rem > 0) parts.push(trio(rem, false));
    return parts.join(' ').trim();
  },
  en(n) {
    if (n === 0) return 'zero';
    const u = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const t = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    function trio(x) {
      let out = '';
      const c = Math.floor(x / 100), rest = x % 100;
      if (c > 0) { out += u[c] + ' hundred'; if (rest > 0) out += ' '; }
      if (rest > 0) {
        if (rest < 20) out += u[rest];
        else { out += t[Math.floor(rest / 10)]; if (rest % 10) out += '-' + u[rest % 10]; }
      }
      return out;
    }
    const scales = [['billion', 1e9], ['million', 1e6], ['thousand', 1e3]];
    let rem = n, parts = [];
    for (const [name, div] of scales) {
      const q = Math.floor(rem / div); rem %= div;
      if (q > 0) parts.push(trio(q) + ' ' + name);
    }
    if (rem > 0) parts.push(trio(rem));
    return parts.join(' ').trim();
  },
  es(n) {
    if (n === 0) return 'cero';
    const u = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
    const t = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
    const cien = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
    function tens(x) {
      if (x <= 29) return u[x];
      const d = Math.floor(x / 10), uni = x % 10;
      return uni === 0 ? t[d] : t[d] + ' y ' + u[uni];
    }
    function trio(x) {
      if (x === 100) return 'cien';
      let out = '';
      const c = Math.floor(x / 100), rest = x % 100;
      if (c > 0) { out += cien[c]; if (rest > 0) out += ' '; }
      if (rest > 0) out += tens(rest);
      return out;
    }
    const scales = [['mil millones', 1e9], ['millón', 1e6], ['mil', 1e3]];
    let rem = n, parts = [];
    // Milliards & millions (espagnol) : on traite le bloc des millions globalement pour « millones ».
    const millonesQ = Math.floor(n / 1e6);
    if (millonesQ > 0) {
      rem = n % 1e6;
      const milesDeMillon = Math.floor(millonesQ / 1e3), restoMillon = millonesQ % 1e3;
      let mtxt = '';
      if (milesDeMillon > 0) mtxt += (milesDeMillon === 1 ? 'mil' : trio(milesDeMillon) + ' mil') + (restoMillon > 0 ? ' ' : '');
      if (restoMillon > 0) mtxt += trio(restoMillon);
      parts.push((millonesQ === 1 ? 'un millón' : mtxt.trim() + ' millones'));
    } else { rem = n; }
    const milQ = Math.floor(rem / 1e3); rem %= 1e3;
    if (milQ > 0) parts.push(milQ === 1 ? 'mil' : trio(milQ) + ' mil');
    if (rem > 0) parts.push(trio(rem));
    // « uno » → « un » devant un nom d'échelle déjà géré ci-dessus ; « ciento » correct.
    return parts.join(' ').trim();
  },
};

// Turc : concaténatif. 100 = « yüz » et 1000 = « bin » sans « bir » ; mais « bir milyon » / « bir milyar ».
TOWORDS.tr = function (n) {
  const ones = ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
  const tens = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
  if (n === 0) return 'sıfır';
  function threeDigits(num, isThousands) {
    const words = [];
    const h = Math.floor(num / 100), t = Math.floor((num % 100) / 10), o = num % 10;
    if (h > 0) { if (h > 1) words.push(ones[h]); words.push('yüz'); }
    if (t > 0) words.push(tens[t]);
    if (o > 0) { if (!(isThousands && num === 1)) words.push(ones[o]); } // « bin » seul, pas « bir bin »
    return words;
  }
  const scaleWords = ['', 'bin', 'milyon', 'milyar'];
  const groups = [];
  let rest = n;
  while (rest > 0) { groups.push(rest % 1000); rest = Math.floor(rest / 1000); }
  const out = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const gw = threeDigits(g, i === 1);
    for (let k = 0; k < gw.length; k++) out.push(gw[k]);
    if (i > 0) out.push(scaleWords[i]);
  }
  return out.join(' ');
};

// Arabe (standard moderne) : forme « convertisseur » sans désinences casuelles (إعراب/تنوين omis).
// Unité avant dizaine reliées par « و » ; accord des échelles (ألف/ألفان/آلاف puis ألف au singulier ≥ 11).
TOWORDS.ar = function (n) {
  n = Number(n);
  if (!Number.isFinite(n)) return '';
  n = Math.trunc(n);
  if (n === 0) return 'صفر';
  if (n < 0) n = -n;
  const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const HUNDREDS = ['', 'مائة', 'مئتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  function under1000(x) {
    const parts = [];
    const h = Math.floor(x / 100), rest = x % 100;
    if (h > 0) parts.push(HUNDREDS[h]);
    if (rest > 0) {
      if (rest < 10) parts.push(ONES[rest]);
      else if (rest < 20) parts.push(TEENS[rest - 10]);
      else {
        const u = rest % 10, t = Math.floor(rest / 10);
        if (u > 0) parts.push(ONES[u] + ' و' + TENS[t]);
        else parts.push(TENS[t]);
      }
    }
    return parts.join(' و');
  }
  function scaleWord(x, forms) {
    if (x === 1) return forms.one;
    if (x === 2) return forms.two;
    if (x >= 3 && x <= 10) return under1000(x) + ' ' + forms.plural;
    return under1000(x) + ' ' + forms.singular;
  }
  const MILLIARD = { one: 'مليار', two: 'ملياران', plural: 'مليارات', singular: 'مليار' };
  const MILLION = { one: 'مليون', two: 'مليونان', plural: 'ملايين', singular: 'مليون' };
  const THOUSAND = { one: 'ألف', two: 'ألفان', plural: 'آلاف', singular: 'ألف' };
  const milliards = Math.floor(n / 1000000000);
  const millions = Math.floor((n % 1000000000) / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const units = n % 1000;
  const segments = [];
  if (milliards > 0) segments.push(scaleWord(milliards, MILLIARD));
  if (millions > 0) segments.push(scaleWord(millions, MILLION));
  if (thousands > 0) segments.push(scaleWord(thousands, THOUSAND));
  if (units > 0) segments.push(under1000(units));
  return segments.join(' و');
};

// Chinois (simplifié, forme 一二三) : regroupement par 万/亿 ; insertion du 零 de liaison aux
// frontières de tranche (trou en tête OU en queue de tranche, ou tranche médiane sautée). 二 partout (pas 两).
TOWORDS.zh = function (n) {
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n === 0) return '零';
  function fourDigits(num) {
    const smallUnits = ['', '十', '百', '千'];
    let s = '', zeroPending = false, started = false;
    let str = String(num);
    while (str.length < 4) str = '0' + str;
    for (let i = 0; i < 4; i++) {
      const d = Number(str.charAt(i)), pos = 3 - i;
      if (d === 0) { if (started) zeroPending = true; }
      else { if (zeroPending) { s += '零'; zeroPending = false; } s += digits[d] + smallUnits[pos]; started = true; }
    }
    return s;
  }
  const sectionUnits = ['', '万', '亿'];
  const sections = [];
  let rest = n;
  while (rest > 0) { sections.push(rest % 10000); rest = Math.floor(rest / 10000); }
  let result = '', prevSec = -1, gap = false;
  for (let i = sections.length - 1; i >= 0; i--) {
    const sec = sections[i];
    if (sec === 0) { if (prevSec >= 0) gap = true; continue; }
    const secStr = fourDigits(sec);
    if (prevSec >= 0 && (prevSec % 10 === 0 || sec < 1000 || gap)) result += '零';
    result += secStr;
    if (i > 0) result += sectionUnits[i];
    prevSec = sec;
    gap = false;
  }
  if (result.indexOf('一十') === 0) result = result.slice(1); // « 一十 » initial → « 十 »
  return result;
};

// ════════════════════ Registre des calculatrices ════════════════════
const CALCS = {
  // ── 1) Pourcentage : 3 modes (X% de Y · X est quel % de Y · variation X→Y) ──
  percent: {
    blocks: [
      { fields: [{ key: 'a', type: 'number', ph: '20' }, { key: 'b', type: 'number', ph: '150' }],
        calc: (v) => (Number.isNaN(v.a) || Number.isNaN(v.b)) ? null : v.a / 100 * v.b,
        out: (v, r, L, T) => `${T.tpl(fmt(v.a, L), fmt(v.b, L))} = <b class="calc-out">${fmt(r, L)}</b>` },
      { fields: [{ key: 'a', type: 'number', ph: '30' }, { key: 'b', type: 'number', ph: '150' }],
        calc: (v) => (Number.isNaN(v.a) || Number.isNaN(v.b) || v.b === 0) ? null : v.a / v.b * 100,
        out: (v, r, L, T) => `${T.tpl(fmt(v.a, L), fmt(v.b, L))} = <b class="calc-out">${T.pct(fmt(r, L))}</b>` },
      { fields: [{ key: 'a', type: 'number', ph: '150' }, { key: 'b', type: 'number', ph: '180' }],
        calc: (v) => (Number.isNaN(v.a) || Number.isNaN(v.b) || v.a === 0) ? null : (v.b - v.a) / v.a * 100,
        out: (v, r, L, T) => `${T.lead} <b class="calc-out">${r > 0 ? '+' : ''}${T.pct(fmt(r, L))}</b>` },
    ],
    i18n: {
      fr: { note: 'Calcul instantané, 100 % dans votre navigateur. Aucune donnée envoyée.', blocks: [
        { q: 'Combien font X % de Y ?', labels: { a: 'Pourcentage (X)', b: 'Valeur (Y)' }, T: { tpl: (a, b) => `<b>${a} %</b> de <b>${b}</b>`, pct: (x) => `${x} %` } },
        { q: 'X représente quel pourcentage de Y ?', labels: { a: 'Valeur (X)', b: 'Total (Y)' }, T: { tpl: (a, b) => `<b>${a}</b> sur <b>${b}</b>`, pct: (x) => `${x} %` } },
        { q: 'Variation en % de X à Y', labels: { a: 'Valeur initiale (X)', b: 'Valeur finale (Y)' }, T: { lead: 'Variation :', pct: (x) => `${x} %` } },
      ] },
      en: { note: 'Instant calculation, 100 % in your browser. No data sent.', blocks: [
        { q: 'What is X% of Y?', labels: { a: 'Percentage (X)', b: 'Value (Y)' }, T: { tpl: (a, b) => `<b>${a}%</b> of <b>${b}</b>`, pct: (x) => `${x}%` } },
        { q: 'X is what percent of Y?', labels: { a: 'Value (X)', b: 'Total (Y)' }, T: { tpl: (a, b) => `<b>${a}</b> of <b>${b}</b>`, pct: (x) => `${x}%` } },
        { q: 'Percent change from X to Y', labels: { a: 'Initial value (X)', b: 'Final value (Y)' }, T: { lead: 'Change:', pct: (x) => `${x}%` } },
      ] },
      es: { note: 'Cálculo instantáneo, 100 % en tu navegador. No se envía ningún dato.', blocks: [
        { q: '¿Cuánto es X% de Y?', labels: { a: 'Porcentaje (X)', b: 'Valor (Y)' }, T: { tpl: (a, b) => `<b>${a}%</b> de <b>${b}</b>`, pct: (x) => `${x}%` } },
        { q: '¿X es qué porcentaje de Y?', labels: { a: 'Valor (X)', b: 'Total (Y)' }, T: { tpl: (a, b) => `<b>${a}</b> de <b>${b}</b>`, pct: (x) => `${x}%` } },
        { q: 'Variación en % de X a Y', labels: { a: 'Valor inicial (X)', b: 'Valor final (Y)' }, T: { lead: 'Variación:', pct: (x) => `${x}%` } },
      ] },
      ar: { note: 'حساب فوري، 100٪ داخل متصفحك. لا تُرسَل أي بيانات.', blocks: [
        { q: 'كم يساوي X٪ من Y؟', labels: { a: 'النسبة المئوية (X)', b: 'القيمة (Y)' }, T: { tpl: (a, b) => `<b>${a}٪</b> من <b>${b}</b>`, pct: (x) => `${x}٪` } },
        { q: 'كم نسبة X من Y؟', labels: { a: 'القيمة (X)', b: 'الإجمالي (Y)' }, T: { tpl: (a, b) => `<b>${a}</b> من <b>${b}</b>`, pct: (x) => `${x}٪` } },
        { q: 'نسبة التغيّر من X إلى Y', labels: { a: 'القيمة الأولية (X)', b: 'القيمة النهائية (Y)' }, T: { lead: 'التغيّر:', pct: (x) => `${x}٪` } },
      ] },
      zh: { note: '即时计算，100% 在你的浏览器中完成。不发送任何数据。', blocks: [
        { q: 'Y 的 X% 是多少？', labels: { a: '百分比 (X)', b: '数值 (Y)' }, T: { tpl: (a, b) => `<b>${b}</b> 的 <b>${a}%</b>`, pct: (x) => `${x}` } },
        { q: 'X 占 Y 的百分之几？', labels: { a: '数值 (X)', b: '总计 (Y)' }, T: { tpl: (a, b) => `<b>${a}</b> 占 <b>${b}</b>`, pct: (x) => `${x}%` } },
        { q: '从 X 到 Y 的百分比变化', labels: { a: '初始值 (X)', b: '最终值 (Y)' }, T: { lead: '变化：', pct: (x) => `${x}%` } },
      ] },
      tr: { note: 'Anında hesaplama, %100 tarayıcınızda. Hiçbir veri gönderilmez.', blocks: [
        { q: "Y'nin %X'i kaçtır?", labels: { a: 'Yüzde (X)', b: 'Değer (Y)' }, T: { tpl: (a, b) => `<b>${b}</b> değerinin <b>%${a}</b>'i`, pct: (x) => `${x}` } },
        { q: "X, Y'nin yüzde kaçıdır?", labels: { a: 'Değer (X)', b: 'Toplam (Y)' }, T: { tpl: (a, b) => `<b>${a}</b> / <b>${b}</b>`, pct: (x) => `%${x}` } },
        { q: "X'ten Y'ye yüzde değişim", labels: { a: 'Başlangıç değeri (X)', b: 'Son değer (Y)' }, T: { lead: 'Değişim:', pct: (x) => `%${x}` } },
      ] },
    },
  },

  // ── 2) Dates : 2 blocs (jours entre deux dates · âge/temps écoulé) ──
  dates: {
    blocks: [
      { fields: [{ key: 'd1', type: 'date' }, { key: 'd2', type: 'date' }],
        calc: (v) => {
          if (!v.d1 || !v.d2) return null;
          const days = Math.round((v.d2 - v.d1) / 86400000);
          return { days, weeks: days / 7, months: days / 30.44 };
        },
        out: (v, r, L, T) => `<b class="calc-out">${fmt(r.days, L)}</b> ${T.days} · ${fmt(Math.round(r.weeks * 10) / 10, L)} ${T.weeks} · ${fmt(Math.round(r.months * 10) / 10, L)} ${T.months}` },
      { fields: [{ key: 'birth', type: 'date' }],
        calc: (v) => {
          if (!v.birth) return null;
          const now = new Date(); now.setHours(12, 0, 0, 0);
          if (v.birth > now) return null;
          let y = now.getFullYear() - v.birth.getFullYear();
          let m = now.getMonth() - v.birth.getMonth();
          let d = now.getDate() - v.birth.getDate();
          if (d < 0) { m -= 1; const prev = new Date(now.getFullYear(), now.getMonth(), 0).getDate(); d += prev; }
          if (m < 0) { y -= 1; m += 12; }
          return { y, m, d };
        },
        out: (v, r, L, T) => `<b class="calc-out">${fmt(r.y, L)} ${T.years}</b> ${fmt(r.m, L)} ${T.months} ${fmt(r.d, L)} ${T.days}` },
    ],
    i18n: {
      fr: { note: 'Calcul instantané, 100 % dans votre navigateur. Aucune donnée envoyée.', blocks: [
        { q: 'Jours entre deux dates', labels: { d1: 'Date de début', d2: 'Date de fin' }, T: { days: 'jours', weeks: 'semaines', months: 'mois' } },
        { q: 'Âge / temps écoulé', labels: { birth: 'Date de naissance' }, T: { years: 'ans', months: 'mois', days: 'jours' } },
      ] },
      en: { note: 'Instant calculation, 100 % in your browser. No data sent.', blocks: [
        { q: 'Days between two dates', labels: { d1: 'Start date', d2: 'End date' }, T: { days: 'days', weeks: 'weeks', months: 'months' } },
        { q: 'Age / time elapsed', labels: { birth: 'Date of birth' }, T: { years: 'years', months: 'months', days: 'days' } },
      ] },
      es: { note: 'Cálculo instantáneo, 100 % en tu navegador. No se envía ningún dato.', blocks: [
        { q: 'Días entre dos fechas', labels: { d1: 'Fecha de inicio', d2: 'Fecha de fin' }, T: { days: 'días', weeks: 'semanas', months: 'meses' } },
        { q: 'Edad / tiempo transcurrido', labels: { birth: 'Fecha de nacimiento' }, T: { years: 'años', months: 'meses', days: 'días' } },
      ] },
      ar: { note: 'حساب فوري، 100٪ داخل متصفحك. لا تُرسَل أي بيانات.', blocks: [
        { q: 'عدد الأيام بين تاريخين', labels: { d1: 'تاريخ البداية', d2: 'تاريخ النهاية' }, T: { days: 'يومًا', weeks: 'أسبوعًا', months: 'شهرًا' } },
        { q: 'العمر / الوقت المنقضي', labels: { birth: 'تاريخ الميلاد' }, T: { years: 'سنة', months: 'شهرًا', days: 'يومًا' } },
      ] },
      zh: { note: '即时计算，100% 在你的浏览器中完成。不发送任何数据。', blocks: [
        { q: '两个日期之间的天数', labels: { d1: '开始日期', d2: '结束日期' }, T: { days: '天', weeks: '周', months: '个月' } },
        { q: '年龄 / 经过的时间', labels: { birth: '出生日期' }, T: { years: '岁', months: '个月', days: '天' } },
      ] },
      tr: { note: 'Anında hesaplama, %100 tarayıcınızda. Hiçbir veri gönderilmez.', blocks: [
        { q: 'İki tarih arasındaki gün sayısı', labels: { d1: 'Başlangıç tarihi', d2: 'Bitiş tarihi' }, T: { days: 'gün', weeks: 'hafta', months: 'ay' } },
        { q: 'Yaş / geçen süre', labels: { birth: 'Doğum tarihi' }, T: { years: 'yıl', months: 'ay', days: 'gün' } },
      ] },
    },
  },

  // ── 3) TVA : 1 bloc (HT↔TTC) ──
  tva: {
    blocks: [
      { fields: [{ key: 'amount', type: 'number', ph: '100' }, { key: 'rate', type: 'number', ph: '20', default: '20' }, { key: 'dir', type: 'select', opts: ['ht2ttc', 'ttc2ht'], default: 'ht2ttc' }],
        calc: (v) => {
          if (Number.isNaN(v.amount) || Number.isNaN(v.rate)) return null;
          const f = v.rate / 100;
          if (v.dir === 'ttc2ht') { const ht = v.amount / (1 + f); return { ht, tva: v.amount - ht, ttc: v.amount }; }
          return { ht: v.amount, tva: v.amount * f, ttc: v.amount * (1 + f) };
        },
        out: (v, r, L, T) => `${T.ht} <b>${fmtN(r.ht, L, 2)}</b> · ${T.tva} <b>${fmtN(r.tva, L, 2)}</b> · ${T.ttc} <b class="calc-out">${fmtN(r.ttc, L, 2)}</b>` },
    ],
    i18n: {
      fr: { note: 'Calcul instantané, 100 % dans votre navigateur. Aucune donnée envoyée.', blocks: [
        { q: 'Calcul de TVA', labels: { amount: 'Montant', rate: 'Taux de TVA (%)', dir: 'Sens du calcul' }, optLabels: { ht2ttc: 'HT → TTC', ttc2ht: 'TTC → HT' }, T: { ht: 'HT', tva: 'TVA', ttc: 'TTC' } },
      ] },
      en: { note: 'Instant calculation, 100 % in your browser. No data sent.', blocks: [
        { q: 'VAT calculation', labels: { amount: 'Amount', rate: 'VAT rate (%)', dir: 'Direction' }, optLabels: { ht2ttc: 'Net → Gross', ttc2ht: 'Gross → Net' }, T: { ht: 'Net', tva: 'VAT', ttc: 'Gross' } },
      ] },
      es: { note: 'Cálculo instantáneo, 100 % en tu navegador. No se envía ningún dato.', blocks: [
        { q: 'Cálculo de IVA', labels: { amount: 'Importe', rate: 'Tipo de IVA (%)', dir: 'Sentido' }, optLabels: { ht2ttc: 'Sin IVA → Con IVA', ttc2ht: 'Con IVA → Sin IVA' }, T: { ht: 'Base', tva: 'IVA', ttc: 'Total' } },
      ] },
      ar: { note: 'حساب فوري، 100٪ داخل متصفحك. لا تُرسَل أي بيانات.', blocks: [
        { q: 'حساب ضريبة القيمة المضافة', labels: { amount: 'المبلغ', rate: 'نسبة الضريبة (٪)', dir: 'اتجاه الحساب' }, optLabels: { ht2ttc: 'بدون ضريبة ← شامل', ttc2ht: 'شامل ← بدون ضريبة' }, T: { ht: 'بدون ضريبة', tva: 'الضريبة', ttc: 'الإجمالي' } },
      ] },
      zh: { note: '即时计算，100% 在你的浏览器中完成。不发送任何数据。', blocks: [
        { q: '增值税计算', labels: { amount: '金额', rate: '税率 (%)', dir: '计算方向' }, optLabels: { ht2ttc: '不含税 → 含税', ttc2ht: '含税 → 不含税' }, T: { ht: '不含税', tva: '税额', ttc: '含税' } },
      ] },
      tr: { note: 'Anında hesaplama, %100 tarayıcınızda. Hiçbir veri gönderilmez.', blocks: [
        { q: 'KDV hesaplama', labels: { amount: 'Tutar', rate: 'KDV oranı (%)', dir: 'Yön' }, optLabels: { ht2ttc: 'Hariç → Dahil', ttc2ht: 'Dahil → Hariç' }, T: { ht: 'Hariç', tva: 'KDV', ttc: 'Dahil' } },
      ] },
    },
  },

  // ── 4) Pourboire : 1 bloc (pourboire, total, par personne) ──
  tip: {
    blocks: [
      { fields: [{ key: 'bill', type: 'number', ph: '50' }, { key: 'pct', type: 'number', ph: '10', default: '10' }, { key: 'people', type: 'number', ph: '1', default: '1' }],
        calc: (v) => {
          if (Number.isNaN(v.bill) || Number.isNaN(v.pct)) return null;
          const people = Number.isNaN(v.people) ? 1 : v.people;
          const tip = v.bill * v.pct / 100, total = v.bill + tip;
          return { tip, total, perPerson: total / Math.max(1, people) };
        },
        out: (v, r, L, T) => `${T.tip} <b>${fmtN(r.tip, L, 2)}</b> · ${T.total} <b>${fmtN(r.total, L, 2)}</b> · ${T.per} <b class="calc-out">${fmtN(r.perPerson, L, 2)}</b>` },
    ],
    i18n: {
      fr: { note: 'Calcul instantané, 100 % dans votre navigateur. Aucune donnée envoyée.', blocks: [
        { q: 'Calcul du pourboire', labels: { bill: 'Montant de l’addition', pct: 'Pourboire (%)', people: 'Nombre de personnes' }, T: { tip: 'Pourboire', total: 'Total', per: 'Par personne' } },
      ] },
      en: { note: 'Instant calculation, 100 % in your browser. No data sent.', blocks: [
        { q: 'Tip calculation', labels: { bill: 'Bill amount', pct: 'Tip (%)', people: 'Number of people' }, T: { tip: 'Tip', total: 'Total', per: 'Per person' } },
      ] },
      es: { note: 'Cálculo instantáneo, 100 % en tu navegador. No se envía ningún dato.', blocks: [
        { q: 'Cálculo de la propina', labels: { bill: 'Importe de la cuenta', pct: 'Propina (%)', people: 'Número de personas' }, T: { tip: 'Propina', total: 'Total', per: 'Por persona' } },
      ] },
      ar: { note: 'حساب فوري، 100٪ داخل متصفحك. لا تُرسَل أي بيانات.', blocks: [
        { q: 'حساب البقشيش', labels: { bill: 'قيمة الفاتورة', pct: 'البقشيش (٪)', people: 'عدد الأشخاص' }, T: { tip: 'البقشيش', total: 'الإجمالي', per: 'لكل شخص' } },
      ] },
      zh: { note: '即时计算，100% 在你的浏览器中完成。不发送任何数据。', blocks: [
        { q: '小费计算', labels: { bill: '账单金额', pct: '小费 (%)', people: '人数' }, T: { tip: '小费', total: '合计', per: '每人' } },
      ] },
      tr: { note: 'Anında hesaplama, %100 tarayıcınızda. Hiçbir veri gönderilmez.', blocks: [
        { q: 'Bahşiş hesaplama', labels: { bill: 'Hesap tutarı', pct: 'Bahşiş (%)', people: 'Kişi sayısı' }, T: { tip: 'Bahşiş', total: 'Toplam', per: 'Kişi başı' } },
      ] },
    },
  },

  // ── 6) Chiffres romains : 2 blocs (nombre → romain · romain → nombre) ──
  roman: {
    blocks: [
      { fields: [{ key: 'n', type: 'number', ph: '2024' }],
        calc: (v) => {
          if (Number.isNaN(v.n)) return null;
          const r = toRoman(v.n);
          return r == null ? { err: true } : { roman: r };
        },
        out: (v, r, L, T) => r.err ? `<span class="calc-err">${T.range}</span>` : `<b class="calc-out">${esc(r.roman)}</b>` },
      { fields: [{ key: 'r', type: 'text', ph: 'MMXXIV' }],
        calc: (v) => {
          if (!v.r) return null;
          const n = fromRoman(v.r);
          return n == null ? { err: true } : { n };
        },
        out: (v, r, L, T) => r.err ? `<span class="calc-err">${T.invalid}</span>` : `<b class="calc-out">${fmt(r.n, L)}</b>` },
    ],
    i18n: {
      fr: { note: 'Calcul instantané, 100 % dans votre navigateur. Aucune donnée envoyée.', blocks: [
        { q: 'Nombre → chiffres romains', labels: { n: 'Nombre (1 à 3999)' }, T: { range: 'Nombre hors plage (1 à 3999).' } },
        { q: 'Chiffres romains → nombre', labels: { r: 'Chiffres romains' }, T: { invalid: 'Chiffres romains invalides.' } },
      ] },
      en: { note: 'Instant calculation, 100 % in your browser. No data sent.', blocks: [
        { q: 'Number → Roman numerals', labels: { n: 'Number (1 to 3999)' }, T: { range: 'Number out of range (1 to 3999).' } },
        { q: 'Roman numerals → number', labels: { r: 'Roman numerals' }, T: { invalid: 'Invalid Roman numerals.' } },
      ] },
      es: { note: 'Cálculo instantáneo, 100 % en tu navegador. No se envía ningún dato.', blocks: [
        { q: 'Número → números romanos', labels: { n: 'Número (1 a 3999)' }, T: { range: 'Número fuera de rango (1 a 3999).' } },
        { q: 'Números romanos → número', labels: { r: 'Números romanos' }, T: { invalid: 'Números romanos no válidos.' } },
      ] },
      ar: { note: 'حساب فوري، 100٪ داخل متصفحك. لا تُرسَل أي بيانات.', blocks: [
        { q: 'رقم ← أرقام رومانية', labels: { n: 'الرقم (من 1 إلى 3999)' }, T: { range: 'الرقم خارج النطاق (1 إلى 3999).' } },
        { q: 'أرقام رومانية ← رقم', labels: { r: 'الأرقام الرومانية' }, T: { invalid: 'أرقام رومانية غير صالحة.' } },
      ] },
      zh: { note: '即时计算，100% 在你的浏览器中完成。不发送任何数据。', blocks: [
        { q: '数字 → 罗马数字', labels: { n: '数字（1 到 3999）' }, T: { range: '数字超出范围（1 到 3999）。' } },
        { q: '罗马数字 → 数字', labels: { r: '罗马数字' }, T: { invalid: '无效的罗马数字。' } },
      ] },
      tr: { note: 'Anında hesaplama, %100 tarayıcınızda. Hiçbir veri gönderilmez.', blocks: [
        { q: 'Sayı → Roma rakamları', labels: { n: 'Sayı (1 - 3999)' }, T: { range: 'Sayı aralık dışında (1 - 3999).' } },
        { q: 'Roma rakamları → sayı', labels: { r: 'Roma rakamları' }, T: { invalid: 'Geçersiz Roma rakamları.' } },
      ] },
    },
  },

  // ── 7) Nombre en lettres : 1 bloc (fr/en/es UNIQUEMENT) ──
  towords: {
    blocks: [
      { fields: [{ key: 'n', type: 'number', ph: '1234' }],
        calc: (v, L) => {
          if (Number.isNaN(v.n) || !Number.isInteger(v.n) || v.n < 0 || v.n > 999999999999) return null;
          const fn = TOWORDS[L] || TOWORDS.fr;
          return { words: fn(v.n) };
        },
        out: (v, r, L, T) => `<b class="calc-out calc-out-words">${esc(r.words)}</b>` },
    ],
    i18n: {
      fr: { note: 'Calcul instantané, 100 % dans votre navigateur. Aucune donnée envoyée.', blocks: [
        { q: 'Nombre en toutes lettres', labels: { n: 'Nombre (0 à 999 999 999 999)' }, T: {} },
      ] },
      en: { note: 'Instant calculation, 100 % in your browser. No data sent.', blocks: [
        { q: 'Number to words', labels: { n: 'Number (0 to 999,999,999,999)' }, T: {} },
      ] },
      es: { note: 'Cálculo instantáneo, 100 % en tu navegador. No se envía ningún dato.', blocks: [
        { q: 'Número en letras', labels: { n: 'Número (0 a 999.999.999.999)' }, T: {} },
      ] },
      tr: { note: 'Anında hesaplama, %100 tarayıcınızda. Hiçbir veri gönderilmez.', blocks: [
        { q: 'Sayı yazıyla', labels: { n: 'Sayı (0 – 999.999.999.999)' }, T: {} },
      ] },
      ar: { note: 'حساب فوري، 100% في متصفحك. لا تُرسَل أي بيانات.', blocks: [
        { q: 'الرقم بالحروف', labels: { n: 'الرقم (0 – 999999999999)' }, T: {} },
      ] },
      zh: { note: '即时计算，100% 在您的浏览器中完成，不发送任何数据。', blocks: [
        { q: '数字转中文', labels: { n: '数字（0 – 999,999,999,999）' }, T: {} },
      ] },
    },
  },
};

// ════════════════════ Montage générique ════════════════════
export function mountCalc(view, id, opts = {}) {
  const def = CALCS[id];
  if (!def) { view.innerHTML = '<p class="text-vermillon font-bold">Calculatrice inconnue.</p>'; return; }
  // Locale effective : si l'outil ne fournit pas la langue (ex. towords ar/zh/tr), on retombe sur fr.
  const wanted = INTL[opts.locale] ? opts.locale : 'fr';
  const locale = def.i18n[wanted] ? wanted : 'fr';
  const t = def.i18n[locale];

  const root = el('div', 'calc-root');
  if (opts.rtl) root.dir = 'rtl';
  const grid = el('div', 'calc-grid');

  def.blocks.forEach((block, bi) => {
    const tb = (t.blocks && t.blocks[bi]) || {};
    const card = el('div', 'calc-card');
    card.appendChild(el('h2', 'calc-q', esc(tb.q || '')));
    const row = el('div', 'calc-row');

    const inputs = block.fields.map((field) => {
      const wrap = el('div', 'calc-field');
      const label = (tb.labels && tb.labels[field.key]) || field.key;
      const lab = el('label', null, esc(label));
      lab.htmlFor = `c-${id}-${bi}-${field.key}`;
      let inp;
      if (field.type === 'select') {
        inp = el('select', 'calc-in');
        (field.opts || []).forEach((val) => {
          const o = el('option', null, esc((tb.optLabels && tb.optLabels[val]) || val));
          o.value = val; inp.appendChild(o);
        });
        if (field.default != null) inp.value = field.default;
      } else {
        inp = el('input', 'calc-in');
        if (field.type === 'date') { inp.type = 'date'; }
        else if (field.type === 'text') { inp.type = 'text'; inp.autocomplete = 'off'; }
        else { inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; }
        if (field.ph != null) inp.placeholder = field.ph;
        if (field.default != null) inp.value = field.default;
      }
      inp.id = lab.htmlFor;
      inp.setAttribute('aria-label', label);
      wrap.appendChild(lab); wrap.appendChild(inp); row.appendChild(wrap);
      return { field, inp };
    });
    card.appendChild(row);
    const res = el('div', 'calc-res is-empty', '—');
    card.appendChild(res);

    const recompute = () => {
      const v = {};
      for (const { field, inp } of inputs) {
        if (field.type === 'number') v[field.key] = num(inp.value);
        else if (field.type === 'date') v[field.key] = pdate(inp.value);
        else v[field.key] = inp.value;
      }
      const r = block.calc(v, locale);
      if (r == null) { res.className = 'calc-res is-empty'; res.textContent = '—'; return; }
      res.className = 'calc-res'; res.innerHTML = block.out(v, r, locale, tb.T || {});
    };
    inputs.forEach(({ inp }) => { inp.addEventListener('input', recompute); inp.addEventListener('change', recompute); });
    recompute(); // valeurs par défaut éventuelles → résultat immédiat
    grid.appendChild(card);
  });

  root.appendChild(grid);
  root.appendChild(el('div', 'calc-note', `${SHIELD}<span>${esc(t.note)}</span>`));
  view.innerHTML = '';
  view.appendChild(root);
  const first = root.querySelector('.calc-in');
  if (first) first.focus();
}

// Exports pour tests unitaires Node (fonctions pures, langue-agnostiques sauf towords).
export const _internals = { toRoman, fromRoman, towords: TOWORDS, num };
