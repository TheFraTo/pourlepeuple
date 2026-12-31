import type { FastifyInstance } from 'fastify';
import { TOOL_PAGES, GROUPS, FR_KEYWORDS, type ToolPage, type GroupKey } from '../config/tools.js';
import { SYNONYMES_RECHERCHE } from '../config/recherche-synonymes.js';
import { CAUSES, FLAGS, RELIABILITY, bestReliability, type Cause } from '../config/causes.js';
import {
  type Locale, ENABLED_LOCALES, isRtl, SITE_NAME, HTML_LANG, OG_LOCALE, HREFLANG, LANG_LABEL,
  localeBase, CATEGORY_LABEL, CATEGORY_PATH, CATEGORY_INTRO, CATEGORY_ICON, CHROME, toolTrans, causeTrans, CAUSE_I18N, RELIABILITY_LABEL, SEO_UI,
} from '../config/i18n.js';
import { completerInstance, SOURCE_URL } from '../config/instance.js';
import { OUTILS_LIES } from '../config/tools-lies.js';

const SITE = 'https://pourlepeuple.fr';
const SITE_UPDATED = '2026-06-05'; // lastmod du sitemap (Z4)

const LEGAL_PATHS: Record<'notice' | 'privacy', Record<string, string>> = {
  notice: { fr: '/mentions-legales', en: '/en/legal-notice', es: '/es/aviso-legal', ar: '/ar/ishaar-qanuni', zh: '/zh/falu-shengming', tr: '/tr/yasal-bildirim' },
  privacy: { fr: '/politique-de-confidentialite', en: '/en/privacy-policy', es: '/es/privacidad', ar: '/ar/siyasat-khususiya', zh: '/zh/yinsi-zhengce', tr: '/tr/gizlilik-politikasi' },
};
const legalLinks = (which: 'notice' | 'privacy'): Array<{ locale: Locale; path: string }> =>
  [{ locale: 'fr', path: LEGAL_PATHS[which].fr }, { locale: 'en', path: LEGAL_PATHS[which].en }, { locale: 'es', path: LEGAL_PATHS[which].es }, { locale: 'ar', path: LEGAL_PATHS[which].ar }, { locale: 'zh', path: LEGAL_PATHS[which].zh }, { locale: 'tr', path: LEGAL_PATHS[which].tr }];
export const legalHref = (which: 'notice' | 'privacy', locale: Locale): string => LEGAL_PATHS[which][locale] ?? LEGAL_PATHS[which].fr;

const HEART_SVG = `<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;

// Libellé de la nav de sélection de langue (aria-label), par locale.
const LANG_NAV: Record<Locale, string> = { fr: 'Langue', en: 'Language', es: 'Idioma', ar: 'اللغة', zh: '语言', tr: 'Dil' };

// Drapeaux SVG inline par langue (auto-hébergés, optimisés pour ~18×12 px). AR = vert (arabe/KSA).
const STAR = 'M0,-1 0.2245,-0.309 0.9511,-0.309 0.3633,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.3633,0.118 -0.9511,-0.309 -0.2245,-0.309Z';
const FLAG_SVG: Record<Locale, string> = {
  fr: `<svg viewBox="0 0 24 16" width="100%" height="100%" style="display:block" aria-hidden="true"><rect width="24" height="16" fill="#fff"/><rect width="8" height="16" fill="#0055A4"/><rect x="16" width="8" height="16" fill="#EF4135"/></svg>`,
  en: `<svg viewBox="0 0 24 16" width="100%" height="100%" style="display:block" aria-hidden="true"><rect width="24" height="16" fill="#012169"/><path fill="none" d="M0,0 24,16 M24,0 0,16" stroke="#fff" stroke-width="3.5"/><path fill="none" d="M0,0 24,16 M24,0 0,16" stroke="#C8102E" stroke-width="1.7"/><path fill="none" d="M12,0V16 M0,8H24" stroke="#fff" stroke-width="5"/><path fill="none" d="M12,0V16 M0,8H24" stroke="#C8102E" stroke-width="3"/></svg>`,
  es: `<svg viewBox="0 0 24 16" width="100%" height="100%" style="display:block" aria-hidden="true"><rect width="24" height="16" fill="#AA151B"/><rect y="4" width="24" height="8" fill="#F1BF00"/></svg>`,
  ar: `<svg viewBox="0 0 24 16" width="100%" height="100%" style="display:block" aria-hidden="true"><rect width="24" height="16" fill="#006C35"/><rect x="3.5" y="9.4" width="17" height="1.1" rx="0.55" fill="#fff"/><path fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" d="M3.5 5.8c2-1.1 4 1.1 6 0s4-1.1 6 0 2.6 0.5 4.6 0.2"/></svg>`,
  zh: `<svg viewBox="0 0 24 16" width="100%" height="100%" style="display:block" aria-hidden="true"><rect width="24" height="16" fill="#DE2910"/><g fill="#FFDE00"><path transform="translate(5,4.2) scale(3)" d="${STAR}"/><path transform="translate(9.5,2) scale(0.95)" d="${STAR}"/><path transform="translate(11.3,4) scale(0.95)" d="${STAR}"/><path transform="translate(11.3,6.4) scale(0.95)" d="${STAR}"/><path transform="translate(9.5,8.2) scale(0.95)" d="${STAR}"/></g></svg>`,
  tr: `<svg viewBox="0 0 24 16" width="100%" height="100%" style="display:block" aria-hidden="true"><rect width="24" height="16" fill="#E30A17"/><circle cx="9.2" cy="8" r="3.8" fill="#fff"/><circle cx="10.6" cy="8" r="3" fill="#E30A17"/><path fill="#fff" transform="translate(14.2,8) scale(2.1)" d="${STAR}"/></svg>`,
};

/**
 * Le logo officiel : un seul mot,
 * une couleur par partie — « Pour » en bleu, « Le » en noir, « Peuple » en rouge, « .fr »
 * en gris. L'en-tête affichait jusque-là « pour le peuple.fr », en minuscules et en trois mots.
 *
 * Reproduit en TEXTE, dans la Fraunces déjà chargée, et non avec l'image : celle-ci pèse
 * 860 Ko et son fond beige n'est pas transparent. Un logo ne se traduit pas : il est le même
 * dans les six langues. Les noms traduits (`SITE_NAME`) restent dans les titres et le pied
 * de page, où ils servent de nom et non de marque.
 */
const LOGO = '<span class="text-bleu">Pour</span><span class="text-ink">Le</span>'
  + '<span class="text-vermillon">Peuple</span><span class="font-semibold text-ink-faint">.fr</span>';

const header = (locale: Locale = 'fr', links: Array<{ locale: Locale; path: string }> = []): string => {
  const home = localeBase(locale) || '/';
  const logo = LOGO;
  const langItem = (l: { locale: Locale; path: string }): string => {
    const active = l.locale === locale;
    const flag = `<span class="inline-block h-3 w-[18px] shrink-0 overflow-hidden rounded-[2px] border border-[#0000001f] leading-none${active ? ' ring-2 ring-[#e0392b]' : ''}">${FLAG_SVG[l.locale] ?? ''}</span>`;
    const code = `<span class="hidden sm:inline">${l.locale.toUpperCase()}</span>`;
    const label = escapeAttr(LANG_LABEL[l.locale]);
    return active
      // `min-h-11` porte la cible tactile de 18x12 px a 18x44, EN HAUTEUR SEULEMENT.
      //
      // Mesure a 375 px : le lien faisait exactement la taille de son drapeau, sans le
      // moindre rembourrage. Un premier essai avec `px-1` a fait DEBORDER l'en-tete de
      // 2 px — six langues x 8 px = 48 px ajoutes, alors que la rangee n'avait aucune
      // marge : le coeur « Soutenir une cause » passait par-dessus le bord.
      //
      // La hauteur, elle, ne coute rien. Et elle suffit : le critere WCAG 2.2 AA 2.5.8
      // prevoit une exception d'espacement — une cible plus petite que 24x24 est
      // conforme si un cercle de 24 px centre sur chaque cible n'en croise aucune
      // autre. Les drapeaux font 18 px avec 8 px d'ecart, soit 26 px entre centres :
      // l'exception s'applique deja horizontalement. C'est la hauteur de 12 px qui
      // rendait le lien difficile a viser, et c'est elle qu'on corrige.
      ? `<span class="inline-flex min-h-11 items-center gap-1 text-ink" aria-current="true" title="${label}">${flag}${code}</span>`
      : `<a href="${l.path}" hreflang="${HREFLANG[l.locale]}" class="inline-flex min-h-11 items-center gap-1 text-ink-faint hover:text-vermillon" title="${label}" aria-label="${label}">${flag}${code}</a>`;
  };
  const switcher = links.length > 1
    ? `<nav class="flex items-center gap-2 sm:gap-2.5 text-[11px] font-bold" aria-label="${escapeAttr(LANG_NAV[locale])}">${links.map(langItem).join('')}</nav>`
    : '';
  const supportLabel = escapeAttr(locale === 'fr' ? 'Soutenir une cause' : CHROME[locale].navSupport);
  // Rangée d'icônes de catégories (desktop) → accès direct aux pages catégories.
  const catNav = `<nav class="hidden items-center gap-0.5 md:flex" aria-label="${escapeAttr(CATEGORIES_HEADING[locale])}">${groupsWithTools(locale)
    .map((g) => `<a href="${categoryUrlPath(g, locale)}" title="${escapeAttr(CATEGORY_LABEL[g][locale])}" aria-label="${escapeAttr(CATEGORY_LABEL[g][locale])}" class="cat-nav-ico inline-flex h-9 w-9 items-center justify-center rounded" style="--c:${GROUPS[g].hex}">${CATEGORY_ICON[g]}</a>`)
    .join('')}</nav>`;
  return `
  <header class="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
    <div class="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between gap-4">
      <a href="${home}" class="font-display text-lg sm:text-2xl font-black tracking-tight whitespace-nowrap text-ink">${logo}</a>
      ${catNav}
      <div class="flex items-center gap-3 sm:gap-4">
        ${switcher}
        <a href="${home}#solidarite" class="don-heart" data-track="heart" data-cause="_" aria-label="${supportLabel}" title="${supportLabel}">${HEART_SVG}</a>
      </div>
    </div>
    <div class="tricolore h-[3px]"></div>
  </header>`;
};

const footer = (locale: Locale = 'fr'): string => {
  const home = localeBase(locale) || '/';
  const c = locale === 'fr' ? null : CHROME[locale];
  const tagline = c ? c.footerTagline : 'outils fichiers libres &amp; souverains, faits en France.';
  const privacy = c ? c.footerPrivacy : 'Vos fichiers ne sont jamais conservés · purge automatique.';
  const credit = c ? c.footerCredit : 'Logiciel libre (AGPL-3.0) : voir le code source';
  const creditHtml = `<a href="${SOURCE_URL}" target="_blank" rel="noopener" class="font-semibold hover:text-vermillon">${credit}</a>`;
  const nav = c
    ? { home: c.navHome, support: c.navSupport, legal: c.navLegal, privacy: c.navPrivacy }
    : { home: 'Accueil', support: 'Soutenir une cause', legal: 'Mentions légales', privacy: 'Confidentialité' };
  return `
  <footer class="mt-auto">
    <div class="tricolore h-[3px]"></div>
    <div class="mx-auto max-w-6xl px-6 py-8 flex flex-col gap-4 text-sm text-ink-soft">
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div><span class="font-display font-bold text-ink">${escapeAttr(SITE_NAME[locale])}</span> — ${tagline}</div>
        <div class="text-ink-faint">${privacy}</div>
      </div>
      <nav class="flex flex-wrap gap-x-5 gap-y-1 text-ink-faint" aria-label="Footer">
        <a href="${home}" class="hover:text-vermillon">${nav.home}</a>
        <a href="${home}#solidarite" class="hover:text-vermillon">${nav.support}</a>
        <a href="${legalHref('notice', locale)}" class="hover:text-vermillon">${nav.legal}</a>
        <a href="${legalHref('privacy', locale)}" class="hover:text-vermillon">${nav.privacy}</a>
      </nav>
      <div class="text-ink-faint">${creditHtml}</div>
    </div>
  </footer>`;
};

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Sérialise un objet en bloc JSON-LD sûr (échappe `<` pour éviter toute sortie de balise). */
const ldScript = (obj: unknown): string =>
  `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

export const shell = (opts: {
  title: string;
  description: string;
  canonical: string;
  main: string;
  jsonLd?: unknown[];
  noindex?: boolean;
  locale?: Locale;
  links?: Array<{ locale: Locale; path: string }>;
  /** CSS propre a la page, injecte dans <head>. Reserve aux pages a charte distincte
   *  (page a charte propre). Meme fente que `fontStyle`, deja utilisee pour zh et ar. */
  headStyle?: string;
  /** true => n'emet pas <script src="/app.js">. Pour une page 100 % statique, sans
   *  interaction : economise 129 Ko au chargement a froid. Effet de bord : le beacon
   *  de comptage du coeur de don est perdu sur cette page (le lien, lui, fonctionne). */
  noApp?: boolean;
}): string => {
  const locale = opts.locale ?? 'fr';
  const links = opts.links ?? [];
  const hreflang = links.map((l) => `<link rel="alternate" hreflang="${HREFLANG[l.locale]}" href="${SITE}${l.path}" />`).join('\n  ');
  const xdefault = links.find((l) => l.locale === 'fr');
  const fontStyle =
    locale === 'zh'
      ? '<style>body,.font-display{font-family:"Noto Sans SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif}</style>'
      : locale === 'ar'
        ? '<style>body,.font-display{font-family:"Noto Naskh Arabic","Segoe UI",Tahoma,system-ui,serif}</style>'
        : '';
  return `<!DOCTYPE html>
<html lang="${HTML_LANG[locale]}"${isRtl(locale) ? ' dir="rtl"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="${opts.noindex ? 'noindex,follow' : 'index,follow'}" />
  <meta name="theme-color" content="#fbf7ef" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <title>${escapeAttr(opts.title)}</title>
  <meta name="description" content="${escapeAttr(opts.description)}" />
  <link rel="canonical" href="${opts.canonical}" />
  <meta property="og:site_name" content="${escapeAttr(SITE_NAME[locale])}" />
  <meta property="og:locale" content="${OG_LOCALE[locale]}" />
  ${links.filter((l) => l.locale !== locale).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l.locale]}" />`).join('\n  ')}
  <meta property="og:title" content="${escapeAttr(opts.title)}" />
  <meta property="og:description" content="${escapeAttr(opts.description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${opts.canonical}" />
  <meta property="og:image" content="${SITE}/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${SITE}/og.png" />
  <meta name="twitter:title" content="${escapeAttr(opts.title)}" />
  <meta name="twitter:description" content="${escapeAttr(opts.description)}" />
  <link rel="stylesheet" href="/assets/app.css" />
  ${hreflang}${xdefault ? `\n  <link rel="alternate" hreflang="x-default" href="${SITE}${xdefault.path}" />` : ''}
  ${fontStyle}${opts.headStyle ?? ''}
  ${(opts.jsonLd ?? []).map(ldScript).join('\n  ')}
</head>
<body class="min-h-screen bg-paper text-ink antialiased flex flex-col">
${header(locale, links)}
${opts.main}
${footer(locale)}
  ${opts.noApp ? '' : '<script type="module" src="/app.js"></script>'}
</body>
</html>`;
};

/** Normalise pour la recherche : minuscules + suppression des accents. */
/**
 * Normalisation commune a l'index de recherche et aux requetes du visiteur. Elle DOIT rester
 * identique a `_norm` dans public/app.js : si les deux divergent, l'index et la requete ne
 * parlent plus la meme langue et la recherche ne trouve plus rien.
 *
 * L'apostrophe est SUPPRIMEE, et non remplacee par une espace : « d'un » et « dun » se
 * rejoignent alors sur la meme forme. Sans cela, « reduire la taille dun pdf » ne trouvait
 * rien, l'index portant « d'un ». Les trois apostrophes (droite, courbe, accent) sont
 * traitees ensemble, parce que les claviers n'en produisent pas la meme.
 */
export const norm = (s: string): string => s.toLowerCase().normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/['’ʼ]/g, '');

// ── i18n : chemins & liens (hreflang + sélecteur) ────────────────────────────
const homeUrlPath = (l: Locale): string => localeBase(l) || '/';
function toolUrlPath(t: ToolPage, l: Locale): string | null {
  if (l === 'fr') return t.path;
  const tr = toolTrans(l, t.id);
  return tr ? `/${l}/${CATEGORY_PATH[t.group][l]}/${tr.slug}` : null;
}
const homeLinks = (): Array<{ locale: Locale; path: string }> =>
  ENABLED_LOCALES.map((l) => ({ locale: l, path: homeUrlPath(l) }));
function toolLinks(t: ToolPage): Array<{ locale: Locale; path: string }> {
  return ENABLED_LOCALES.flatMap((l) => {
    const p = toolUrlPath(t, l);
    return p ? [{ locale: l, path: p }] : [];
  });
}

// ── i18n : pages catégories (URLs + maillage hreflang) ───────────────────────
/**
 * Slug de page catégorie spécifique, quand `CATEGORY_PATH[g][l]` entrerait en collision avec
 * une autre route déjà enregistrée. Ne change PAS les URLs d'outils (qui restent sous CATEGORY_PATH).
 * Cas : `/es/privacidad` est déjà la page « Política de privacidad » (légale) → la catégorie
 * Confidentialité en ES utilise un slug dédié.
 */
const CATEGORY_PAGE_SLUG_OVERRIDE: Partial<Record<GroupKey, Partial<Record<Locale, string>>>> = {
  Confidentialité: { es: 'confidencialidad' },
};
/** Segment d'URL de la PAGE catégorie (peut différer du segment des outils en cas de collision). */
const categoryPageSlug = (g: GroupKey, l: Locale): string =>
  CATEGORY_PAGE_SLUG_OVERRIDE[g]?.[l] ?? CATEGORY_PATH[g][l];
/** URL d'une page catégorie pour une langue. FR = `/${prefix}` ; localisé = `/${loc}/${slug}`. */
const categoryUrlPath = (g: GroupKey, l: Locale): string =>
  l === 'fr' ? `/${GROUPS[g].prefix}` : `/${l}/${categoryPageSlug(g, l)}`;
/** Outils d'une catégorie visibles dans une langue (FR, ou traduction présente). */
function toolsInCategory(g: GroupKey, locale: Locale): ToolPage[] {
  return TOOL_PAGES.filter((t) => t.group === g && (locale === 'fr' || !!toolTrans(locale, t.id)));
}
/** Groupes ayant au moins un outil visible dans la langue (exclut IA, vide). */
function groupsWithTools(locale: Locale): GroupKey[] {
  return (Object.keys(GROUPS) as GroupKey[]).filter((g) => toolsInCategory(g, locale).length > 0);
}
/** Liens hreflang d'une catégorie pour toutes les langues activées où elle a des outils. */
function categoryLinks(g: GroupKey): Array<{ locale: Locale; path: string }> {
  return ENABLED_LOCALES.flatMap((l) => (toolsInCategory(g, l).length > 0 ? [{ locale: l, path: categoryUrlPath(g, l) }] : []));
}
/** Mot « outils » localisé (FR codé en dur ; sinon CHROME[locale].toolsWord). */
const toolsWord = (locale: Locale): string => (locale === 'fr' ? 'outils' : CHROME[locale].toolsWord);
/** H1/titre localisé d'un outil (FR depuis t.h1, sinon traduction). */
const toolH1 = (t: ToolPage, locale: Locale): string => (locale === 'fr' ? t.h1 : (toolTrans(locale, t.id)?.h1 ?? t.h1));

/** Carte d'outil localisée (réutilisée par les pages catégories FR + localisées). */
// ── Icônes par outil (line, stroke=currentColor, 20px) — repli sur l'icône de catégorie ──
const SW = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
const ICO: Record<string, string> = {
  sign: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M3 19c3 1 4-1 6-1s3 2 6 1"/><path d="M14 4l3 3-8 8-4 1 1-4z"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l3 3"/></svg>`,
  cut: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 17M8 16.5L20 7"/></svg>`,
  qr: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3"/><path d="M14 21h7M21 17v4"/></svg>`,
  compress: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 4v6M9 7l3-3 3 3M12 20v-6M9 17l3 3 3-3"/></svg>`,
  merge: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 8v8M8 6h4a4 4 0 0 1 4 4M8 18h4a4 4 0 0 0 4-4"/></svg>`,
  convert: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 9a8 8 0 0 1 13-3M20 15a8 8 0 0 1-13 3"/><path d="M17 3v3h-3M7 21v-3h3"/></svg>`,
  blur: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3s6 6 6 10a6 6 0 0 1-12 0c0-4 6-10 6-10z"/></svg>`,
  split: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="6" width="7" height="12" rx="1"/><rect x="14" y="6" width="7" height="12" rx="1"/><path d="M12 3v18"/></svg>`,
  rotate: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6"/><path d="M20 4v6h-6"/></svg>`,
  crop: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/></svg>`,
  stamp: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M5 21h14"/><path d="M9 17h6v-2l-1-3a3 3 0 1 0-4 0l-1 3z"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  unlock: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 7-1.6"/></svg>`,
  scan: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M20 7V5a1 1 0 0 0-1-1h-2M4 17v2a1 1 0 0 0 1 1h2M20 17v2a1 1 0 0 1-1 1h-2M4 12h16"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  resize: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 9V4h5M20 15v5h-5"/><rect x="4" y="4" width="16" height="16" rx="1"/></svg>`,
  text: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M5 6V4h14v2M12 4v16M9 20h6"/></svg>`,
  // ── PDF — opérations supplémentaires ──
  burst: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="8" height="11" rx="1"/><path d="M14 9h3v11h-8v-3"/><path d="M17 12h3v11h-8v-3"/></svg>`,
  hashpage: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M10 9.5h5M9.5 14.5h5M11.5 8l-1 8M14 8l-1 8"/></svg>`,
  img2pdf: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="5" width="11" height="9" rx="1"/><circle cx="6.5" cy="8.5" r="1"/><path d="M3 12l3-2 3 2.5"/><path d="M16 11l3 3 3-3M19 14V6"/></svg>`,
  pdf2img: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="11" height="14" rx="1"/><path d="M6 7h5M6 10h5"/><path d="M21 13l-3-3-3 3M18 10v8"/></svg>`,
  archive: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/></svg>`,
  wrench: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M15 5a4 4 0 0 0-5 5L4 16l4 4 6-6a4 4 0 0 0 5-5l-2.5 2.5L17 10l-1.5-2.5z"/></svg>`,
  office: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 9l1.5 6L12 9l2.5 6L16 9"/></svg>`,
  wordout: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M13 4H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7"/><path d="M8 12l1 4 1.5-4 1.5 4 1-4"/><path d="M16 7h5M19 5v4"/></svg>`,
  diff: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/><path d="M5.5 9h3M15.5 9h3M15.5 13h3M15.5 15h3"/></svg>`,
  html: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M8 9l-3 3 3 3M16 9l3 3-3 3M13 7l-2 10"/></svg>`,
  form: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M6.5 8.5l1.5 1.5 2.5-3"/><path d="M13 8h5"/><path d="M6.5 15l1.5 1.5 2.5-3"/><path d="M13 15h5"/></svg>`,
  redact: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M5 6h7M5 18h5"/><rect x="4" y="9.5" width="16" height="5" rx="1" fill="currentColor" stroke="none"/></svg>`,
  reverse: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M7 21V5M4 8l3-3 3 3"/><path d="M17 3v16M14 16l3 3 3-3"/></svg>`,
  evenodd: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1"/><path d="M15 6h5M15 10h5M15 14h5M15 18h5" stroke-dasharray="0.1 3.5"/></svg>`,
  duplicate: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>`,
  addpage: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 9v6M9 12h6"/></svg>`,
  insert: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="6" width="6" height="12" rx="1"/><rect x="15" y="6" width="6" height="12" rx="1"/><path d="M12 8v8M12 12h0"/><path d="M12 5v2M12 17v2"/></svg>`,
  metaoff: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M20 13.5V6a2 2 0 0 0-2-2h-7.5L4 10.5V18a2 2 0 0 0 2 2h7.5"/><path d="M9 9h.01"/><path d="M17 17l4 4M21 17l-4 4"/></svg>`,
  flatten: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>`,
  booklet: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 5C9 3 6 3 3 4v14c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1z"/><path d="M12 5v15"/></svg>`,
  headerfooter: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 7.5h16M4 16.5h16"/></svg>`,
  markdown: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6 15v-6l2.5 3L11 9v6"/><path d="M15 9v4M13 12l2 2 2-2"/></svg>`,
  attach: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M20 11l-8.5 8.5a4.5 4.5 0 0 1-6.5-6.5L13 4.5a3 3 0 0 1 4.5 4L9 17a1.5 1.5 0 0 1-2.5-2L15 6.5"/></svg>`,
  // ── Image — filtres & opérations ──
  gif: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M11 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 2.4-2v-.5h-1.4"/></svg>`,
  raw: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="M14 20l-3-4-3 3"/><path d="M14 14h6M17 11v6"/></svg>`,
  grayscale: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/></svg>`,
  sepia: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3s6 6 6 11a6 6 0 0 1-12 0c0-5 6-11 6-11z"/><path d="M9.5 13a2.5 2.5 0 0 0 2.5 2.5"/></svg>`,
  invert: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/><path d="M12 3v18"/></svg>`,
  contrast: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/><path d="M5 8h3M5 16h3"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 8h10M18 8h2M4 16h2M10 16h10"/><circle cx="16" cy="8" r="2"/><circle cx="8" cy="16" r="2"/></svg>`,
  sharpen: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3l9 16H3z"/><path d="M12 8v7"/></svg>`,
  denoise: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 8h.01M11 8h.01M15 8h.01M9 12h.01M13 12h.01M17 12h.01M7 16h.01M11 16h.01M15 16h.01"/></svg>`,
  pixelate: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="0.5"/><rect x="11" y="3" width="4" height="4" rx="0.5"/><rect x="3" y="11" width="4" height="4" rx="0.5"/><rect x="13" y="11" width="8" height="8" rx="0.5"/></svg>`,
  mirror: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3v18"/><path d="M9 7l-5 5 5 5z"/><path d="M15 7l5 5-5 5z"/></svg>`,
  border: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="1"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg>`,
  rounded: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 12V8a4 4 0 0 1 4-4h4"/><path d="M20 12v4a4 4 0 0 1-4 4h-4"/></svg>`,
  trim: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M8 3v13a2 2 0 0 0 2 2h11" stroke-dasharray="2.5 2.5"/><path d="M3 8h13a2 2 0 0 1 2 2v11" stroke-dasharray="2.5 2.5"/></svg>`,
  fill: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M5 13l6-6 6 6-5 5a2 2 0 0 1-3 0z"/><path d="M11 7L8 4"/><path d="M19 16s2 2 2 3a2 2 0 0 1-4 0c0-1 2-3 2-3z"/></svg>`,
  channel: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="9" cy="9" r="5"/><circle cx="15" cy="9" r="5"/><circle cx="12" cy="15" r="5"/></svg>`,
  swapcolor: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="8" cy="8" r="4"/><path d="M14 14h6v6h-6z"/><path d="M11 11l4 4" stroke-dasharray="2 2"/></svg>`,
  favicon: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8.5l1.1 2.3 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z" fill="currentColor" stroke="none"/></svg>`,
  appicons: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="4"/></svg>`,
  socialcrop: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="6" width="8" height="12" rx="1"/><rect x="13" y="8" width="8" height="8" rx="1"/></svg>`,
  contactsheet: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16M15 4v16M3 9.5h18M3 14.5h18"/></svg>`,
  sprite: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="7" width="6" height="10" rx="1"/><rect x="9" y="7" width="6" height="10" rx="1"/><rect x="15" y="7" width="6" height="10" rx="1"/></svg>`,
  palette: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.5-.5-2.5S14.5 13 16 13h2a3 3 0 0 0 3-3 7 7 0 0 0-7-7z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="11" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/></svg>`,
  histogram: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 20V12M9 20V6M14 20v-9M20 20V8"/></svg>`,
  code: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/></svg>`,
  optimize: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M13 3L4 14h6l-1 7 9-11h-6z" fill="currentColor" stroke="none"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
  lqip: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="M21 15l-5-4-4 3.5" stroke-dasharray="2.5 2"/></svg>`,
  // ── QR / codes-barres ──
  barcode: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 6v12M7 6v12M10 6v12M13 6v12M17 6v12M20 6v12"/></svg>`,
  // ── Confidentialité & sécurité ──
  shieldoff: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="M9 9l6 6M15 9l-6 6"/></svg>`,
  info: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/></svg>`,
  fingerprint: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M6 11a6 6 0 0 1 12 0v2"/><path d="M9 11a3 3 0 0 1 6 0v3a4 4 0 0 1-.5 2"/><path d="M12 11v4M6 14v2a3 3 0 0 0 .5 1.7"/></svg>`,
  filetype: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M13 3H7a2 2 0 0 0-2 2v9"/><path d="M13 3v5h5"/><circle cx="13" cy="16" r="4"/><path d="M16 19l3 3"/></svg>`,
  key: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="8" cy="8" r="4"/><path d="M11 11l8 8M16 16l2-2M18 18l2-2"/></svg>`,
  // ── Documents & texte ──
  csv: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 5v14M15 5v14"/></svg>`,
  json: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M9 4C6 4 7 9 4 9c3 0 2 5 5 5M15 4c3 0 2 5 5 5-3 0-2 5-5 5" transform="translate(0 2)"/></svg>`,
  count: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M5 5h14M5 10h10M5 15h14M5 19h7"/></svg>`,
  case: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M3 17l3-8 3 8M4 14h4"/><path d="M19 11a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 2.4-2"/><path d="M21 11v5"/></svg>`,
  // ── Audio ──
  audioconv: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M9 16V6l8-1.5V14"/><circle cx="6.5" cy="16" r="2.5"/><circle cx="15.5" cy="14" r="2.5"/></svg>`,
  waveform: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>`,
  videoaudio: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="5" width="13" height="11" rx="2"/><path d="M16 9l5-2.5v9L16 13"/><path d="M6 19h8"/></svg>`,
  // ── Calculatrices (quelques <text> nécessaires) ──
  percent: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M19 5L5 19"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01"/></svg>`,
  vat: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M7 3h10v17l-2.5-1.4-2.5 1.4-2.5-1.4L7 20z"/><path d="M9.5 8h5M9.5 12h5"/></svg>`,
  coins: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><ellipse cx="9" cy="7" rx="6" ry="2.5"/><path d="M3 7v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V7"/><ellipse cx="15" cy="15" rx="6" ry="2.5"/><path d="M9 15v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4"/></svg>`,
  roman: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true"><text x="12" y="16" font-size="11" font-weight="700" fill="currentColor" text-anchor="middle" font-family="serif">IV</text></svg>`,
  towords: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true"><text x="12" y="16" font-size="10" font-weight="700" fill="currentColor" text-anchor="middle">Abc</text></svg>`,
  receipt: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M6 3h12v18l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>`,
  pencildoc: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="M13 3v5h5"/><path d="M20.5 13.5l-5 5L13 19l.5-2.5z"/></svg>`,
  invoice: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><path d="M6 3h9l3 3v15l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3L6 21z"/><path d="M9 8h4M9 12h6M9 16h6"/></svg>`,
  idcard: `<svg viewBox="0 0 24 24" width="20" height="20" ${SW} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16.5c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2"/><path d="M14 9h4M14 12h4M14 15h2.5"/></svg>`,
};
const TOOL_ICON: Record<string, string> = {
  // ── PDF ──
  'pdf-merge': 'merge', 'pdf-split': 'split', 'pdf-compress': 'compress', 'pdf-split-all': 'burst',
  'pdf-rotate': 'rotate', 'pdf-crop': 'crop', 'pdf-page-numbers': 'hashpage', 'pdf-watermark': 'stamp',
  'pdf-organize': 'grid', 'pdf-from-images': 'img2pdf', 'pdf-to-images': 'pdf2img', 'pdf-pdfa': 'archive',
  'pdf-repair': 'wrench', 'pdf-protect': 'lock', 'pdf-unlock': 'unlock', 'pdf-from-office': 'office',
  'pdf-ocr': 'scan', 'pdf-to-office': 'wordout', 'pdf-compare': 'diff', 'pdf-from-html': 'html',
  'pdf-fill-form': 'form', 'pdf-sign': 'sign', 'pdf-redact': 'redact', 'pdf-reverse': 'reverse',
  'pdf-even-odd': 'evenodd', 'pdf-duplicate': 'duplicate', 'pdf-add-blank': 'addpage', 'pdf-insert': 'insert',
  'pdf-strip-metadata': 'metaoff', 'pdf-flatten': 'flatten', 'pdf-nup': 'grid', 'pdf-booklet': 'booklet',
  'pdf-header-footer': 'headerfooter', 'pdf-bates': 'stamp', 'pdf-extract-text': 'text', 'pdf-to-markdown': 'markdown',
  'pdf-attach': 'attach', 'pdf-edit': 'edit',
  // ── Image ──
  'img-compress': 'compress', 'img-convert': 'convert', 'img-resize': 'resize', 'img-crop': 'crop',
  'img-rotate': 'rotate', 'img-watermark': 'stamp', 'img-meme': 'text', 'img-to-gif': 'gif',
  'img-from-html': 'html', 'img-raw': 'raw', 'img-remove-bg': 'cut', 'img-grayscale': 'grayscale',
  'img-sepia': 'sepia', 'img-invert': 'invert', 'img-normalize': 'contrast', 'img-threshold': 'grayscale',
  'img-tint': 'fill', 'img-adjust': 'sliders', 'img-blur': 'blur', 'img-sharpen': 'sharpen',
  'img-median': 'denoise', 'img-pixelate': 'pixelate', 'img-blur-region': 'blur', 'img-mirror': 'mirror',
  'img-border': 'border', 'img-rounded': 'rounded', 'img-trim': 'trim', 'img-flatten-transparency': 'fill',
  'img-extract-channel': 'channel', 'img-replace-color': 'swapcolor', 'img-favicon': 'favicon', 'img-app-icons': 'appicons',
  'img-social-crops': 'socialcrop', 'img-contact-sheet': 'contactsheet', 'img-sprite': 'sprite', 'img-palette': 'palette',
  'img-histogram': 'histogram', 'img-base64': 'code', 'img-optimize': 'optimize', 'img-daltonism': 'eye',
  'img-lqip': 'lqip',
  // ── QR & codes-barres ──
  'qr-generate': 'qr', 'qr-barcode': 'barcode', 'qr-read': 'scan',
  // ── Confidentialité & sécurité ──
  'priv-strip-exif': 'shieldoff', 'priv-exif': 'info', 'priv-hash': 'fingerprint', 'priv-filetype': 'filetype',
  'priv-password': 'key', 'priv-redact': 'redact',
  // ── Documents & texte ──
  'doc-md-pdf': 'markdown', 'doc-md-docx': 'markdown', 'doc-md-epub': 'markdown', 'doc-md-html': 'html',
  'doc-convert': 'convert', 'doc-csv-excel': 'csv', 'doc-excel-json': 'json', 'doc-json-excel': 'json',
  'doc-count': 'count', 'doc-case': 'case', 'doc-diff': 'diff',
  // ── Audio ──
  'audio-convert': 'audioconv', 'audio-compress': 'waveform', 'audio-extract': 'videoaudio',
  // ── Calculatrices ──
  'calc-percent': 'percent', 'calc-dates': 'calendar', 'calc-tva': 'vat', 'calc-tip': 'coins',
  'calc-roman': 'roman', 'calc-towords': 'towords',
  // ── Modèles ──
  'doc-quittance': 'receipt', 'doc-attestation': 'pencildoc', 'doc-facture': 'invoice', 'doc-cv': 'idcard',
};
const toolIcon = (t: ToolPage): string => (TOOL_ICON[t.id] && ICO[TOOL_ICON[t.id]]) || CATEGORY_ICON[t.group];

const toolCard = (t: ToolPage, _n: number, locale: Locale): string => {
  const hex = GROUPS[t.group].hex;
  const href = toolUrlPath(t, locale) ?? t.path;
  const tr = locale === 'fr' ? null : toolTrans(locale, t.id);
  const h1 = tr ? tr.h1 : t.h1;
  const tagline = tr ? tr.tagline : t.tagline;
  // Recherche : mots-cles de la LANGUE AFFICHEE, avec repli sur le francais quand la
  // traduction n'en fournit pas. Auparavant on indexait toujours le francais ici, alors que
  // l'index de l'accueil indexait la langue affichee : la meme requete ne donnait donc pas
  // le meme resultat selon la page ou on la tapait.
  const motsCles = keywordsFor(t, locale);
  const kw = motsCles.length ? motsCles : (FR_KEYWORDS[t.id] ?? []);
  const search = escapeAttr(norm(`${h1} ${tagline} ${kw.join(' ')} ${synonymesDe(t.id, locale)}`));
  return `
  <a href="${href}" class="tool-card group block p-5" style="--shadow:${hex}" data-group="${t.group}" data-search="${search}">
    <div class="flex items-start gap-3">
      <span class="mt-0.5 inline-flex shrink-0" style="color:${hex}">${toolIcon(t)}</span>
      <span class="block">
        <span class="block font-display text-lg font-bold leading-tight text-ink">${h1}</span>
        <span class="mt-1 block text-sm text-ink-soft">${tagline}</span>
      </span>
    </div>
  </a>`;
};

const chip = (label: string, color: 'bleu' | 'vermillon' | 'ink'): string => {
  const dot = color === 'bleu' ? 'bg-bleu' : color === 'vermillon' ? 'bg-vermillon' : 'bg-ink';
  return `
  <span class="inline-flex items-center gap-2 border border-line-ink px-3 py-1.5 text-sm font-semibold text-ink">
    <span class="inline-block h-2 w-2 ${dot}"></span>${label}
  </span>`;
};

// ── Solidarité (section + pop-ups) ──────────────────────────────────────────
/** Drapeau SVG du pays concerné si la cause y est dédiée, sinon l'emoji thématique. */
const causeIcon = (c: Cause, emojiCls: string): string =>
  c.flag && FLAGS[c.flag]
    ? `<span class="cause-flag">${FLAGS[c.flag]}</span>`
    : `<span class="${emojiCls}">${c.emoji}</span>`;

const causeCard = (c: Cause): string => {
  const rel = RELIABILITY[bestReliability(c)];
  const donateBtns = c.donate
    .map((d) => {
      const label = c.donate.length > 1 ? `Don · ${d.org.split(' — ')[0]}` : 'Faire un don';
      return `<a href="${d.url}" target="_blank" rel="noopener noreferrer" class="btn-don" data-track="don" data-cause="${c.id}">${label}</a>`;
    })
    .join('');
  return `
  <div class="cause-card flex flex-col">
    <div class="flex items-start gap-3">
      ${causeIcon(c, 'text-3xl leading-none')}
      <h3 class="font-display text-lg font-bold leading-tight text-ink">${c.title}</h3>
    </div>
    <span class="reliability mt-3 self-start" style="--rel:${rel.hex}">${rel.label}</span>
    <p class="mt-3 flex-1 text-sm text-ink-soft">${c.intro}</p>
    <div class="mt-4 flex flex-wrap gap-2">
      ${donateBtns}
      <button type="button" class="btn-infos" data-track="infos" data-cause="${c.id}">Plus d’infos</button>
    </div>
  </div>`;
};

const causeModal = (c: Cause): string => {
  const facts = c.facts
    .map(
      (f) =>
        `<li class="border-l-2 border-line-ink pl-3"><p class="text-ink">${f.text}</p><a href="${f.source.url}" target="_blank" rel="noopener noreferrer" class="mt-1 inline-block text-sm text-bleu underline">Source : ${f.source.name} ↗</a></li>`,
    )
    .join('');
  const donate = c.donate
    .map((d) => {
      const r = RELIABILITY[d.reliability];
      return `<div class="border border-line-ink p-3">
        <div class="flex items-center justify-between gap-2">
          <span class="font-display font-bold text-ink">${d.org}</span>
          <span class="reliability-sm" style="--rel:${r.hex}">${r.label}</span>
        </div>
        <p class="mt-1 text-sm text-ink-soft">${d.note}</p>
        <a href="${d.url}" target="_blank" rel="noopener noreferrer" class="btn-don mt-3 inline-block" data-track="don" data-cause="${c.id}">Faire un don →</a>
      </div>`;
    })
    .join('');
  const rel = RELIABILITY[bestReliability(c)];
  return `
  <div id="modal-${c.id}" class="cause-modal" role="dialog" aria-modal="true" aria-label="${escapeAttr(c.title)}" hidden>
    <div class="cause-modal-backdrop" data-close></div>
    <div class="cause-modal-box">
      <button type="button" class="cause-modal-close" data-close aria-label="Fermer">&times;</button>
      <div class="flex items-center gap-3 pr-6">${causeIcon(c, 'text-3xl')}<h3 class="font-display text-2xl font-black text-ink">${c.title}</h3></div>
      <span class="reliability mt-3 inline-block" style="--rel:${rel.hex}">${rel.label}</span>
      <p class="mt-4 text-ink-soft">${c.intro}</p>
      <ul class="mt-5 space-y-4">${facts}</ul>
      <div class="mt-6 border-t-2 border-ink pt-5">
        <p class="font-display text-lg font-bold text-ink">Où faire un don</p>
        <div class="mt-3 grid gap-3">${donate}</div>
        <p class="mt-4 text-xs text-ink-faint">pourlepeuple.fr ne collecte aucun don : ces liens mènent directement au site des associations, où vous donnez en dehors de nous. Le niveau de fiabilité est <strong>notre appréciation</strong> — vérifiez toujours par vous-même avant de donner.</p>
      </div>
    </div>
  </div>`;
};

function renderSolidarity(): string {
  return `
  <section id="solidarite" class="mt-8 bg-ink text-paper" style="scroll-margin-top:4.5rem">
    <div class="tricolore h-[3px]"></div>
    <div class="mx-auto w-full max-w-6xl px-6 py-16 sm:py-20">
      <p class="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-vermillon-ink">Pour le peuple, vraiment</p>
      <h2 class="max-w-3xl font-display text-4xl font-black leading-tight text-paper sm:text-5xl">Le site est libre et gratuit.<br />Et si, ensemble, on tendait la main ?</h2>
      <p class="mt-5 max-w-2xl text-lg leading-relaxed text-paper/70"><strong class="text-paper">pourlepeuple.fr ne collecte aucun don et ne touche aucun argent.</strong> Nous partageons simplement des liens vers des associations reconnues : votre don se fait <strong class="text-paper">directement sur leur site</strong>, jamais par notre intermédiaire. Les badges de fiabilité ne sont qu’une indication de notre part — <strong class="text-paper">vérifiez toujours par vous-même</strong> avant de donner. « Plus d’infos » détaille nos sources.</p>
      <div class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        ${CAUSES.map(causeCard).join('')}
      </div>
    </div>
  </section>
  ${CAUSES.map(causeModal).join('')}`;
}

// ── Bande « Outils les plus utilisés » (haut d'accueil, FR + localisé) ──
const RECENT_TITLE: Record<Locale, string> = { fr: 'Récemment utilisés', en: 'Recently used', es: 'Usados recientemente', ar: 'المستخدمة مؤخرًا', zh: '最近使用', tr: 'Son kullanılanlar' };
/** Conteneur « récemment utilisés » — rempli côté navigateur depuis localStorage, masqué si vide. */
function recentSection(locale: Locale): string {
  return `
    <section id="recent-tools" class="mx-auto w-full max-w-6xl px-6 pt-4 pb-2" hidden>
      <h2 class="mb-4 flex items-center gap-2 font-display text-sm font-black uppercase tracking-[0.18em] text-ink-soft"><span class="inline-block h-2.5 w-2.5 bg-bleu"></span>${RECENT_TITLE[locale]}</h2>
      <div data-recent-grid class="grid grid-cols-2 gap-3 sm:grid-cols-4"></div>
    </section>`;
}

const FEATURED_IDS = ['pdf-sign', 'pdf-edit', 'img-remove-bg', 'qr-generate', 'pdf-compress', 'pdf-merge', 'img-convert', 'img-blur-region'];
const FEATURED_TITLE: Record<Locale, string> = { fr: 'Les outils les plus utilisés', en: 'Most used tools', es: 'Las herramientas más usadas', ar: 'الأدوات الأكثر استخدامًا', zh: '最常用的工具', tr: 'En çok kullanılan araçlar' };
function featuredBand(locale: Locale): string {
  const items = FEATURED_IDS.map((id) => TOOL_PAGES.find((t) => t.id === id)).filter((t): t is ToolPage => !!t);
  const cells = items
    .map((t) => {
      const name = locale === 'fr' ? t.h1 : (toolTrans(locale, t.id)?.h1 ?? t.h1);
      const href = locale === 'fr' ? t.path : (toolUrlPath(t, locale) ?? t.path);
      const hex = GROUPS[t.group].hex;
      return `<a href="${href}" class="tool-card group flex items-center gap-3 p-4" style="--shadow:${hex}"><span class="inline-flex shrink-0" style="color:${hex}">${toolIcon(t)}</span><span class="font-display font-bold leading-tight text-ink">${name}</span></a>`;
    })
    .join('');
  return `
    <section class="mx-auto w-full max-w-6xl px-6 pt-4 pb-6" data-featured>
      <h2 class="mb-4 flex items-center gap-2 font-display text-sm font-black uppercase tracking-[0.18em] text-ink-soft"><span class="inline-block h-2.5 w-2.5 bg-vermillon"></span>${FEATURED_TITLE[locale]}</h2>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">${cells}</div>
    </section>`;
}

// ── Vitrine d'accueil : index de recherche + tuiles de catégories ────────────
/**
 * Index JSON de TOUS les outils visibles dans la locale, émis dans un
 * `<script type="application/json" id="tool-index">` (NON exécuté → conforme CSP,
 * comme le JSON-LD). Lu par public/app.js pour la recherche live de l'accueil.
 * Champs courts : n = nom (H1 localisé), p = URL localisée, g = libellé catégorie, k = mots-clés.
 */
function searchIndexScript(locale: Locale): string {
  const items = groupsWithTools(locale).flatMap((g) =>
    toolsInCategory(g, locale).map((t) => {
      const n = toolH1(t, locale);
      const kws = keywordsFor(t, locale);
      const kw = kws.length ? kws : (FR_KEYWORDS[t.id] ?? []);
      return { n, p: toolUrlPath(t, locale) ?? t.path, g: CATEGORY_LABEL[t.group][locale], k: norm(`${n} ${kw.join(' ')} ${synonymesDe(t.id, locale)}`) };
    }),
  );
  // Échappe `<` (idem JSON-LD) pour ne jamais clore prématurément la balise </script>.
  return `<script type="application/json" id="tool-index">${JSON.stringify(items).replace(/</g, '\\u003c')}</script>`;
}

const SEARCH_RESULTS_LABEL: Record<Locale, string> = { fr: 'Résultats de recherche', en: 'Search results', es: 'Resultados de búsqueda', ar: 'نتائج البحث', zh: '搜索结果', tr: 'Arama sonuçları' };
/**
 * Messages de la recherche, portes par des attributs `data-` plutot que codes en dur dans
 * public/app.js : le script du front n'a aucune notion de langue, et lui en donner une
 * signifierait y recopier six traductions. Le serveur sait deja dans quelle langue il rend
 * la page ; il pose donc le texte, et le script se contente de le lire.
 */
const SEARCH_NONE_LABEL: Record<Locale, string> = {
  fr: 'Aucun outil ne porte ce nom.', en: 'No tool matches that.', es: 'Ninguna herramienta coincide.',
  ar: 'لا توجد أداة مطابقة.', zh: '没有匹配的工具。', tr: 'Eşleşen araç yok.',
};
/** Titre pose au-dessus des resultats de repechage — ceux qui ne correspondent qu'a peu pres. */
const SEARCH_NEAR_LABEL: Record<Locale, string> = {
  fr: 'Rien d’exact. Peut-être :', en: 'Nothing exact. Perhaps:', es: 'Nada exacto. Quizás:',
  ar: 'لا نتيجة مطابقة. ربما:', zh: '没有完全匹配。也许：', tr: 'Tam eşleşme yok. Belki:',
};

/** Conteneur de la liste de résultats live (rempli par app.js sur l'accueil). */
const searchResults = (locale: Locale): string =>
  // Les messages vivent HORS de la liste : le modele de contenu d'un `role="listbox"`
  // n'admet que des `option`, et un paragraphe glisse dedans peut etre purement ignore par
  // un lecteur d'ecran — y compris, ironie, celui qui annonce « rien d'exact, peut-etre ».
  // Cette region sert aussi a annoncer le NOMBRE de resultats, que rien ne disait jusqu'ici.
  `<p id="search-msg" role="status" aria-live="polite" class="mt-3 max-w-2xl border-[1.5px] border-line-ink bg-paper px-4 py-2 text-sm text-ink-soft"`
  + ` data-aucun="${escapeAttr(SEARCH_NONE_LABEL[locale])}" data-approx="${escapeAttr(SEARCH_NEAR_LABEL[locale])}"`
  + ` data-compte="${escapeAttr(SEARCH_COUNT_LABEL[locale])}" data-compte-un="${escapeAttr(SEARCH_COUNT_ONE[locale])}" hidden></p>`
  + `<div id="search-results" class="mt-1 max-w-2xl" role="listbox" aria-label="${escapeAttr(SEARCH_RESULTS_LABEL[locale])}" hidden></div>`;

/**
 * Annonce du nombre de resultats, pour la region `role="status"`. « %n » est remplace par le
 * compte. Sans cela, rien ne signale a qui utilise un lecteur d'ecran que sept propositions
 * viennent d'apparaitre sous le champ.
 */
const SEARCH_COUNT_LABEL: Record<Locale, string> = {
  fr: '%n résultats', en: '%n results', es: '%n resultados',
  ar: '%n نتائج', zh: '%n 个结果', tr: '%n sonuç',
};
/**
 * Le singulier, parce que « 1 résultats » est une faute que tout le monde voit. Le chinois et
 * le turc ne marquent pas le pluriel sur le nom : la forme y est la même, et c'est normal.
 * L'arabe distingue en réalité singulier, duel et pluriel — on s'en tient au singulier et au
 * pluriel, qui couvrent l'essentiel sans prétendre à une grammaire qu'on ne maîtrise pas.
 */
const SEARCH_COUNT_ONE: Record<Locale, string> = {
  fr: '%n résultat', en: '%n result', es: '%n resultado',
  ar: 'نتيجة واحدة', zh: '%n 个结果', tr: '%n sonuç',
};

/**
 * Mots de liaison, par langue : ils sont rendus FACULTATIFS dans la requete au lieu d'etre
 * exiges. Sans cela « pdf vers word » ne trouve rien, l'index portant « pdf en word », et
 * « numeroter les pages » echoue sur le seul « les ».
 *
 * Pourquoi une liste ecrite a la main plutot qu'un seuil statistique : mesure faite sur le
 * catalogue francais, « pdf » figure dans 39 % des outils et « vers » dans 4 %. Un seuil de
 * frequence rendrait donc « pdf » facultatif et « vers » obligatoire — exactement l'inverse
 * de ce qu'il faut. La liste est courte et ne bouge pas : les mots de liaison d'une langue
 * ne changent pas. Le chinois n'en a pas besoin, il ne separe pas ses mots.
 */
const MOTS_LIAISON: Record<Locale, string> = {
  fr: 'a au aux avec dans de des du en et la le les ma mes mon pour sur un une vers',
  en: 'a an and at for from in into my of on or the to with',
  es: 'a al con de del el en la las los mi para por un una y',
  ar: 'في من إلى على عن مع هذا هذه و ال',
  zh: '',
  tr: 'benim bir bu da de ile için su ve veya ya',
};

const SEARCH_HINT_LABEL: Record<Locale, string> = { fr: 'Recherches fréquentes', en: 'Popular searches', es: 'Búsquedas frecuentes', ar: 'عمليات بحث شائعة', zh: '热门搜索', tr: 'Popüler aramalar' };
const SEARCH_SUGGEST_IDS = ['pdf-to-office', 'img-compress', 'img-convert', 'qr-generate'];
/** Quelques suggestions cliquables sous la recherche (amorce + maillage interne). */
function searchSuggestions(locale: Locale): string {
  const items = SEARCH_SUGGEST_IDS
    .map((id) => TOOL_PAGES.find((t) => t.id === id))
    .filter((t): t is ToolPage => !!t && (locale === 'fr' || !!toolTrans(locale, t.id)));
  if (!items.length) return '';
  return `<div class="mt-4 flex max-w-2xl flex-wrap items-center gap-2 text-sm">
    <span class="text-ink-faint">${SEARCH_HINT_LABEL[locale]} :</span>
    ${items.map((t) => `<a href="${toolUrlPath(t, locale) ?? t.path}" class="inline-flex items-center rounded-full border border-line px-3 py-1 font-medium text-ink-soft transition hover:border-vermillon hover:text-vermillon">${toolH1(t, locale)}</a>`).join('')}
  </div>`;
}

const ALL_TOOLS_LABEL: Record<Locale, string> = { fr: 'Tout voir', en: 'View all', es: 'Ver todo', ar: 'عرض الكل', zh: '查看全部', tr: 'Tümünü gör' };
/** Grande tuile cliquable d'une catégorie (vitrine d'accueil). */
function categoryTile(g: GroupKey, locale: Locale): string {
  const tools = toolsInCategory(g, locale);
  const { hex } = GROUPS[g];
  const href = categoryUrlPath(g, locale);
  const label = CATEGORY_LABEL[g][locale];
  const arrow = isRtl(locale) ? '←' : '→';
  // 3 exemples d'outils (liens directs). NB : la tuile NE peut PAS être un <a> (ancres imbriquées
  // invalides → le navigateur ferme l'ancre externe et casse la mise en page). On utilise le pattern
  // « lien étiré » : carte = <div>, un <a> overlay plein-carte mène à la catégorie, les exemples
  // (relative z-10) restent cliquables au-dessus de l'overlay.
  const examples = tools.slice(0, 3)
    .map((t) => `<a href="${toolUrlPath(t, locale) ?? t.path}" class="relative z-10 hover:text-vermillon hover:underline">${toolH1(t, locale)}</a>`)
    .join('<span class="text-ink-faint"> · </span>');
  return `
  <div class="cat-tile tool-card group relative flex flex-col p-6" style="--shadow:${hex}" data-group="${g}">
    <a href="${href}" class="absolute inset-0" aria-label="${escapeAttr(label)} — ${ALL_TOOLS_LABEL[locale]}"></a>
    <div class="flex items-center justify-between gap-3">
      <span class="inline-flex" style="color:${hex}">${CATEGORY_ICON[g]}</span>
      <span class="text-sm font-semibold tabular-nums text-ink-faint">${tools.length} ${toolsWord(locale)}</span>
    </div>
    <span class="mt-4 block font-display text-2xl font-black leading-tight text-ink">${label}</span>
    <span class="mt-2 block text-sm leading-relaxed text-ink-soft">${escapeAttr(CATEGORY_INTRO[g][locale])}</span>
    <span class="mt-3 block text-sm leading-relaxed text-ink-soft">${examples}</span>
    <span class="mt-auto inline-flex items-center gap-1.5 pt-4 font-display text-sm font-bold text-ink group-hover:text-vermillon">${ALL_TOOLS_LABEL[locale]} ${arrow}</span>
  </div>`;
}

const CATEGORIES_HEADING: Record<Locale, string> = { fr: 'Explorer par catégorie', en: 'Browse by category', es: 'Explorar por categoría', ar: 'تصفّح حسب الفئة', zh: '按类别浏览', tr: 'Kategoriye göre keşfet' };
/** Grille de tuiles de catégories (vitrine). */
function categoryGrid(locale: Locale): string {
  const groups = groupsWithTools(locale);
  return `
    <section class="mx-auto w-full max-w-6xl px-6 py-12">
      <h2 class="mb-6 flex items-center gap-3 border-b-2 border-ink pb-3 font-display text-2xl font-black text-ink"><span class="inline-block h-3 w-3 bg-vermillon"></span>${CATEGORIES_HEADING[locale]}</h2>
      <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">${groups.map((g) => categoryTile(g, locale)).join('')}</div>
    </section>`;
}

function renderHome(): string {
  const n = TOOL_PAGES.length;
  const main = `
  <main class="flex-1">
    <section class="border-b border-line">
      <div class="mx-auto w-full max-w-6xl px-6 py-12 sm:py-16">
        <p class="mb-5 text-xs font-bold uppercase tracking-[0.22em] text-vermillon-ink">Des outils pour tous</p>
        <h1 class="max-w-4xl font-display text-5xl font-black leading-[0.95] text-ink sm:text-6xl lg:text-7xl">Vos fichiers, <span class="text-bleu">libres</span>.<br />Vos données, <span class="text-vermillon">à vous</span>.</h1>
        <p class="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">${n} outils libres, gratuits et rapides. Aucune inscription, aucune publicité, aucun traçage — et vos fichiers sont supprimés automatiquement après traitement.</p>
        <div class="mt-8 flex flex-wrap gap-3">
          ${chip('Souverain · hébergé en France', 'bleu')}
          ${chip('Sans traçage ni publicité', 'ink')}
          ${chip('Fichiers purgés automatiquement', 'vermillon')}
          ${chip('100 % gratuit', 'ink')}
        </div>
        <div class="mt-8 max-w-2xl">
          <input id="tool-search" type="search" autocomplete="off" aria-autocomplete="list" data-liaisons="${escapeAttr(MOTS_LIAISON['fr'])}" role="combobox" aria-expanded="false" aria-controls="search-results" aria-label="Rechercher un outil" placeholder="Rechercher parmi les ${n} outils…" class="w-full rounded-none border-[1.5px] border-line-ink bg-paper px-4 py-3 text-base text-ink placeholder:text-ink-faint focus:border-vermillon focus:outline-none" />
          ${searchResults('fr')}
        </div>
        ${searchSuggestions('fr')}
      </div>
    </section>
    ${recentSection('fr')}
    ${featuredBand('fr')}
    ${categoryGrid('fr')}
    ${renderSolidarity()}
  </main>
  ${searchIndexScript('fr')}`;
  return shell({
    title: 'pourlepeuple.fr — Outils PDF & image gratuits, rapides et privés',
    description: 'Plateforme libre et souveraine pour manipuler vos PDF et images : fusionner, diviser, compresser, convertir, redimensionner. Gratuit, sans inscription, sans traçage.',
    canonical: `${SITE}/`,
    main,
    locale: 'fr',
    links: homeLinks(),
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'Organization', '@id': `${SITE}/#org`, name: 'pourlepeuple.fr', url: `${SITE}/`, logo: `${SITE}/icon-512.png`, description: 'Plateforme libre et souveraine d’outils PDF et image, privée et sans traçage.' },
      { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'pourlepeuple.fr', url: `${SITE}/`, inLanguage: 'fr-FR', description: 'Outils PDF & image libres, rapides et privés.', publisher: { '@id': `${SITE}/#org` } },
      { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: TOOL_PAGES.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.h1, url: `${SITE}${t.path}` })) },
    ],
  });
}

function faqFor(t: ToolPage): Array<{ q: string; a: string }> {
  return [
    { q: `Comment ${t.h1.toLowerCase()} en ligne ?`, a: t.intro },
    { q: 'Cet outil est-il vraiment gratuit ?', a: 'Oui : totalement gratuit, sans inscription, sans publicité et sans limite artificielle.' },
    {
      q: 'Mes fichiers sont-ils conservés ou partagés ?',
      a: t.editor
        ? 'Non. Tout le traitement se fait directement dans votre navigateur : votre fichier n’est jamais envoyé sur nos serveurs, ni stocké, ni partagé. Il ne quitte pas votre appareil.'
        : 'Non. Le traitement a lieu sur nos serveurs puis le fichier est immédiatement supprimé, et un nettoyage automatique purge tout résidu. Aucune donnée n’est conservée ni revendue.',
    },
  ];
}

function toolJsonLd(t: ToolPage): unknown[] {
  const faq = faqFor(t);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: t.h1,
      url: `${SITE}${t.path}`,
      description: t.metaDescription,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      isAccessibleForFree: true,
      keywords: keywordsFor(t, 'fr').join(', '),
      publisher: { '@type': 'Organization', name: 'pourlepeuple.fr', url: SITE },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      // Accueil → Page catégorie dédiée → Outil. Le libellé est l'étiquette de groupe lisible
      // (GROUPS[group].label) et concorde avec le fil d'Ariane visible (renderToolPage).
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: GROUPS[t.group].label, item: `${SITE}${categoryUrlPath(t.group, 'fr')}` },
        { '@type': 'ListItem', position: 3, name: t.h1, item: `${SITE}${t.path}` },
      ],
    },
  ];
}

// ── SEO (Z4) : maillage interne « outils similaires » + « recherches associées » ──
/**
 * Synonymes de recherche : ils entrent dans l'index et NULLE PART ailleurs. Contrairement aux
 * mots-cles, ils ne sont ni affiches sous « Recherches frequentes » ni publies en JSON-LD —
 * c'est precisement ce qui autorise le registre familier qu'ils portent. Repli sur le francais
 * quand une langue n'en a pas encore : mieux vaut un terme francais indexe que rien, l'index
 * contenant deja des mots anglais dans toutes les langues (« merge pdf », « pdf to word »).
 */
function synonymesDe(id: string, locale: Locale): string {
  const parLangue = SYNONYMES_RECHERCHE[id];
  if (!parLangue) return '';
  return parLangue[locale] ?? parLangue.fr ?? '';
}

function keywordsFor(t: ToolPage, locale: Locale): string[] {
  return locale === 'fr' ? (FR_KEYWORDS[t.id] ?? []) : (toolTrans(locale, t.id)?.keywords ?? []);
}
/**
 * Outils à proposer au bas d'une page, dans l'ordre.
 *
 * Le graphe de parenté d'abord — opération inverse en tête —, puis la catégorie en repli.
 * L'ancienne version prenait UNIQUEMENT les six premiers outils de la même catégorie, dans
 * l'ordre de déclaration du catalogue : sur « PDF en PowerPoint », elle ne proposait même pas
 * « Office en PDF », l'opération exactement inverse.
 *
 * Le repli par catégorie est conservé pour que le maillage ne soit jamais vide, et il se
 * déclenche aussi quand la langue du visiteur n'a pas encore la traduction des voisins.
 */
function relatedTools(t: ToolPage, locale: Locale): ToolPage[] {
  const parId = new Map(TOOL_PAGES.map((o) => [o.id, o]));
  const utilisable = (o: ToolPage | undefined): o is ToolPage =>
    !!o && o.id !== t.id && (locale === 'fr' || !!toolTrans(locale, o.id));

  const choisis: ToolPage[] = [];
  const ajouter = (o: ToolPage): void => {
    if (choisis.length < 6 && !choisis.some((x) => x.id === o.id)) choisis.push(o);
  };

  for (const id of OUTILS_LIES[t.id] ?? []) {
    const o = parId.get(id);
    if (utilisable(o)) ajouter(o);
  }
  // Moins de trois voisins, c'est une page qui a l'air abandonnée : on complète par la
  // catégorie. Le seuil déclenche le repli ; il ne le borne pas — une fois lancé, il
  // remplit jusqu'à six comme le reste, `ajouter` étant le seul plafond.
  if (choisis.length < 3) {
    for (const o of TOOL_PAGES) {
      if (o.group === t.group && utilisable(o)) ajouter(o);
    }
  }
  return choisis;
}
function seoSections(t: ToolPage, locale: Locale): string {
  const ui = SEO_UI[locale];
  const rel = relatedTools(t, locale);
  const kws = keywordsFor(t, locale);
  const relHtml = rel.length
    ? `
    <section class="mt-14">
      <h2 class="font-display text-2xl font-black text-ink">${ui.related}</h2>
      <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">${rel
        .map((o) => {
          const th = locale === 'fr' ? { h1: o.h1, tagline: o.tagline } : { h1: toolTrans(locale, o.id)!.h1, tagline: toolTrans(locale, o.id)!.tagline };
          return `<a href="${toolUrlPath(o, locale)!}" class="tool-card group block p-4" style="--shadow:${GROUPS[o.group].hex}"><span class="block font-display font-bold leading-tight text-ink">${th.h1}</span><span class="mt-1 block text-sm text-ink-soft">${th.tagline}</span></a>`;
        })
        .join('')}</div>
    </section>`
    : '';
  const kwHtml = kws.length
    ? `
    <section class="mt-12 max-w-3xl">
      <h2 class="font-display text-sm font-bold uppercase tracking-[0.18em] text-ink-soft">${ui.searches}</h2>
      <div class="mt-3 flex flex-wrap gap-2">${kws.map((k) => `<span class="border border-line-ink px-3 py-1 text-sm text-ink">${escapeAttr(k)}</span>`).join('')}</div>
    </section>`
    : '';
  return relHtml + kwHtml;
}

function renderToolPage(t: ToolPage): string {
  const faq = faqFor(t);
  const grp = GROUPS[t.group];
  const main = `
  <main class="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
    <nav class="flex items-center gap-2 text-sm text-ink-soft">
      <a href="/" class="hover:text-vermillon">Accueil</a>
      <span class="text-ink-faint">/</span>
      <a href="${categoryUrlPath(t.group, 'fr')}" class="hover:text-vermillon">${grp.label}</a>
    </nav>
    <div class="mt-6 flex items-center gap-3">
      <span class="inline-block h-3 w-3" style="background:${grp.hex}"></span>
      <span class="text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">${grp.label}</span>
    </div>
    <h1 class="mt-3 font-display text-4xl font-black leading-tight text-ink sm:text-5xl">${t.h1}</h1>
    <p class="mt-3 max-w-2xl text-lg text-ink-soft">${t.intro}</p>
    <div id="view" data-tool="${t.id}" data-hex="${grp.hex}" data-name="${escapeAttr(t.h1)}" class="mt-8"></div>
    <section class="mt-14 max-w-2xl border-t-2 border-ink pt-8">
      <h2 class="font-display text-2xl font-black text-ink">Questions fréquentes</h2>
      <div class="mt-5 space-y-5">
        ${faq.map((x) => `<div><p class="font-display font-bold text-ink">${x.q}</p><p class="mt-1 text-ink-soft">${x.a}</p></div>`).join('')}
      </div>
    </section>
    ${seoSections(t, 'fr')}
  </main>`;
  return shell({
    title: t.title,
    description: t.metaDescription,
    canonical: `${SITE}${t.path}`,
    main,
    locale: 'fr',
    links: toolLinks(t),
    jsonLd: toolJsonLd(t),
  });
}

// ── Pages catégories (vitrine → grille d'outils filtrable d'une catégorie) ───
const CAT_UI: Record<Locale, { kicker: string; allTools: string; searchPlaceholder: (label: string) => string; searchLabel: string; noResults: string }> = {
  fr: { kicker: 'Catégorie', allTools: '← Tous les outils', searchPlaceholder: (l) => `Rechercher dans ${l}…`, searchLabel: 'Rechercher un outil', noResults: 'Aucun outil ne correspond à votre recherche.' },
  en: { kicker: 'Category', allTools: '← All tools', searchPlaceholder: (l) => `Search in ${l}…`, searchLabel: 'Search tools', noResults: 'No tool matches your search.' },
  es: { kicker: 'Categoría', allTools: '← Todas las herramientas', searchPlaceholder: (l) => `Buscar en ${l}…`, searchLabel: 'Buscar herramientas', noResults: 'Ninguna herramienta coincide con tu búsqueda.' },
  ar: { kicker: 'الفئة', allTools: '→ كل الأدوات', searchPlaceholder: (l) => `البحث في ${l}…`, searchLabel: 'البحث عن أداة', noResults: 'لا توجد أداة تطابق بحثك.' },
  zh: { kicker: '类别', allTools: '← 所有工具', searchPlaceholder: (l) => `在${l}中搜索…`, searchLabel: '搜索工具', noResults: '没有与你的搜索匹配的工具。' },
  tr: { kicker: 'Kategori', allTools: '← Tüm araçlar', searchPlaceholder: (l) => `${l} içinde ara…`, searchLabel: 'Araç ara', noResults: 'Aramanızla eşleşen araç yok.' },
};

function renderCategoryPage(group: GroupKey, locale: Locale): string {
  const tools = toolsInCategory(group, locale);
  const { hex } = GROUPS[group];
  const label = CATEGORY_LABEL[group][locale];
  const intro = CATEGORY_INTRO[group][locale];
  const path = categoryUrlPath(group, locale);
  const ui = CAT_UI[locale];
  const homeHref = homeUrlPath(locale);
  const homeLabel = locale === 'fr' ? 'Accueil' : CHROME[locale].breadcrumbHome;
  const title = `${label} — ${tools.length} ${toolsWord(locale)} gratuits, rapides & privés | ${SITE_NAME[locale]}`;
  const main = `
  <main class="flex-1">
    <section class="border-b border-line">
      <div class="mx-auto w-full max-w-6xl px-6 py-12 sm:py-16">
        <nav class="flex items-center gap-2 text-sm text-ink-soft" aria-label="${escapeAttr(locale === 'fr' ? 'Fil d’Ariane' : homeLabel)}">
          <a href="${homeHref}" class="hover:text-vermillon">${homeLabel}</a>
          <span class="text-ink-faint">/</span>
          <span class="text-ink-faint" aria-current="page">${label}</span>
        </nav>
        <div class="mt-6 flex items-center gap-3">
          <span class="inline-block h-3 w-3" style="background:${hex}"></span>
          <span class="text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">${ui.kicker}</span>
        </div>
        <h1 class="mt-3 flex items-center gap-3 font-display text-4xl font-black leading-tight text-ink sm:text-5xl"><span style="color:${hex}">${CATEGORY_ICON[group]}</span>${label}</h1>
        <p class="mt-4 max-w-2xl text-lg leading-relaxed text-ink-soft">${escapeAttr(intro)}</p>
        <p class="mt-3 text-sm font-semibold tabular-nums text-ink-faint">${tools.length} ${toolsWord(locale)}</p>
        <div class="mt-8 max-w-2xl">
          <input id="tool-search" type="search" autocomplete="off" aria-autocomplete="list" data-liaisons="${escapeAttr(MOTS_LIAISON[locale])}" aria-label="${escapeAttr(ui.searchLabel)}" placeholder="${escapeAttr(ui.searchPlaceholder(label))}" class="w-full rounded-none border-[1.5px] border-line-ink bg-paper px-4 py-3 text-base text-ink placeholder:text-ink-faint focus:border-vermillon focus:outline-none" />
        </div>
      </div>
    </section>
    <section data-group="${group}" class="mx-auto w-full max-w-6xl px-6 py-12">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        ${tools.map((t, i) => toolCard(t, i + 1, locale)).join('')}
      </div>
    </section>
    <p id="no-results" class="mx-auto hidden w-full max-w-6xl px-6 pb-8 text-center text-lg text-ink-soft">${ui.noResults}</p>
    <div class="mx-auto w-full max-w-6xl px-6 pb-16">
      <a href="${homeHref}" class="inline-block font-display font-bold text-ink hover:text-vermillon">${ui.allTools}</a>
    </div>
  </main>`;
  return shell({
    title,
    description: intro,
    canonical: `${SITE}${path}`,
    main,
    locale,
    links: categoryLinks(group),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: label,
        url: `${SITE}${path}`,
        inLanguage: HTML_LANG[locale],
        description: intro,
        isPartOf: { '@type': 'WebSite', name: SITE_NAME[locale], url: `${SITE}${homeHref}` },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: homeLabel, item: `${SITE}${homeHref}` },
          { '@type': 'ListItem', position: 2, name: label, item: `${SITE}${path}` },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: label,
        itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: toolH1(t, locale), url: `${SITE}${toolUrlPath(t, locale) ?? t.path}` })),
      },
    ],
  });
}

// ── Pages légales (Mentions légales + Confidentialité) ───────────────────────
const LEGAL_UPDATED = '20 août 2026';

const legalLayout = (kicker: string, title: string, subtitle: string, body: string, updated = `Dernière mise à jour : ${LEGAL_UPDATED}`): string => `
  <main class="flex-1">
    <div class="border-b border-line">
      <div class="mx-auto max-w-3xl px-6 py-12 sm:py-16">
        <p class="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-vermillon-ink">${kicker}</p>
        <h1 class="font-display text-4xl font-black leading-tight text-ink sm:text-5xl">${title}</h1>
        <p class="mt-4 text-lg leading-relaxed text-ink-soft">${subtitle}</p>
        <p class="mt-3 text-sm text-ink-faint">${updated}</p>
      </div>
    </div>
    <div class="mx-auto max-w-3xl px-6 py-12 legal-prose">
      ${completerInstance(body)}
    </div>
  </main>`;

function renderMentionsLegales(): string {
  const body = `
    <section>
      <h2>Un site d’aide, rien de plus</h2>
      <p>pourlepeuple.fr n’est <strong>ni une entreprise, ni une organisation, ni une marque</strong> : c’est simplement un <strong>site d’aide</strong>, mis à disposition gratuitement. Nous sommes là pour une seule chose — <strong>aider les gens à accéder à des outils simples, gratuitement</strong>, sans publicité, sans traçage et sans arrière-pensée.</p>
    </section>
    <section>
      <h2>Éditeur du site</h2>
      <p>Le site <strong>pourlepeuple.fr</strong> est édité par <strong>{{PUBLISHER}}</strong>.</p>
      <p>Directeur de la publication : la direction de {{PUBLISHER}}.</p>
      <p>Contact : {{CONTACT}}</p>
    </section>
    <section>
      <h2>Hébergeur</h2>
      <p>Le site est hébergé en France par :</p>
      {{HOSTING}}
    </section>
    <section>
      <h2>Le site et les logiciels libres</h2>
      <p>Le code du site est un logiciel libre, sous licence AGPL-3.0 : {{SOURCE}}.</p>
      <p>pourlepeuple.fr s’appuie sur de nombreux <strong>logiciels libres</strong> (notamment sharp/libvips, Ghostscript, qpdf, Tesseract, pandoc, FFmpeg, pdf-lib), utilisés conformément à leurs licences respectives — une démarche libre et souveraine au cœur du projet.</p>
    </section>
    <section>
      <h2>Gratuité et absence de garantie</h2>
      <p>pourlepeuple.fr est <strong>entièrement gratuit</strong>, sans publicité ni limite artificielle. Les outils sont fournis « en l’état », sans garantie d’aucune sorte. Vous conservez à tout moment vos fichiers d’origine ; l’éditeur ne saurait être tenu responsable d’une éventuelle perte de données.</p>
    </section>
    <section>
      <h2>Proposer un outil</h2>
      <p>Une idée d’outil qui pourrait aider d’autres personnes ? Écrivez-nous à {{CONTACT}} : toute proposition est la bienvenue.</p>
    </section>
    <section>
      <h2>Liens externes et dons</h2>
      <p>Le site peut contenir des liens vers des sites tiers, notamment les liens de don de la section solidarité. <strong>pourlepeuple.fr ne collecte aucun don et ne touche aucun argent</strong> : ces liens mènent directement au site des associations. L’éditeur n’exerce aucun contrôle sur ces sites tiers et décline toute responsabilité quant à leur contenu et à leur disponibilité. Vérifiez toujours par vous-même avant de donner.</p>
    </section>
    <section>
      <h2>Données personnelles</h2>
      <p>Le traitement de vos données est détaillé dans notre <a href="/politique-de-confidentialite">Politique de confidentialité</a>. En résumé : vos fichiers sont supprimés automatiquement après traitement, et le site ne dépose aucun cookie de suivi.</p>
    </section>
    <section>
      <h2>Droit applicable</h2>
      <p>Les présentes mentions légales sont régies par le droit français. À défaut de résolution amiable, les tribunaux français sont seuls compétents.</p>
    </section>`;
  return shell({
    title: 'Mentions légales — pour le peuple',
    description: completerInstance('Mentions légales de pourlepeuple.fr : un site d’aide gratuit (ni entreprise, ni organisation), édité par {{PUBLISHER}} et hébergé en France. Éditeur, hébergeur et responsabilité.'),
    canonical: `${SITE}/mentions-legales`,
    main: legalLayout('Informations légales', 'Mentions légales', 'Qui édite et héberge pourlepeuple.fr.', body),
    locale: 'fr',
    links: legalLinks('notice'),
  });
}

function renderConfidentialite(): string {
  const body = `
    <section>
      <h2>La vie privée par défaut</h2>
      <p>pourlepeuple.fr est conçu pour être <strong>respectueux de votre vie privée par nature</strong>. Nous traitons le strict minimum de données, nous ne revendons rien, et il n’y a <strong>aucune publicité ni aucun traceur tiers</strong>. Tout est traité sur nos serveurs, en France.</p>
    </section>
    <section>
      <h2>Vos fichiers</h2>
      <ul>
        <li>Ils sont traités <strong>uniquement</strong> pour réaliser l’outil que vous demandez (compression, conversion, etc.).</li>
        <li>Ils sont <strong>supprimés automatiquement</strong> : immédiatement après l’envoi du résultat, et au plus tard par notre purge automatique (rétention maximale de 30 minutes).</li>
        <li>Ils ne sont <strong>jamais</strong> lus par un humain, jamais réutilisés, jamais partagés, jamais envoyés à un service tiers.</li>
        <li>Aucune base de données : nous ne conservons ni vos fichiers, ni leur contenu, ni leurs noms.</li>
      </ul>
    </section>
    <section>
      <h2>Cookies et traceurs</h2>
      <p>Pour les visiteurs du site, <strong>nous ne déposons aucun cookie</strong> et n’utilisons <strong>aucun outil de mesure d’audience tiers</strong> (pas de Google Analytics, pas de pixel publicitaire). C’est pourquoi vous ne voyez aucun bandeau cookies : il n’y en a pas besoin.</p>
      <p>Un unique cookie technique est utilisé <strong>exclusivement</strong> pour la connexion à l’espace d’administration privé (<code>/admin</code>). Il ne concerne pas les visiteurs.</p>
    </section>
    <section>
      <h2>Statistiques anonymes</h2>
      <p>Nous mesurons la fréquentation (nombre de visites, outils les plus utilisés) de façon <strong>anonyme</strong>. Votre adresse IP n’est jamais stockée en clair : elle est immédiatement <strong>transformée par hachage avec un sel quotidien</strong>, ce qui rend impossible de remonter jusqu’à vous. Nous ne conservons que des compteurs agrégés.</p>
      <p>Si vous nous signalez un problème, nous gardons votre message, l’outil et la langue concernés, <strong>sans votre adresse IP</strong>. N’y mettez pas d’informations personnelles. Nous le supprimons sur demande.</p>
    </section>
    <section>
      <h2>Journaux techniques et sécurité</h2>
      <p>Pour la sécurité du service et la lutte contre les abus (limitation de débit, protection contre les attaques), nos serveurs — et notre hébergeur — peuvent traiter temporairement votre adresse IP dans des journaux techniques. Ces journaux <strong>ne servent pas au profilage</strong> et sont conservés de façon limitée.</p>
      <p>L’accès à l’espace d’administration est en outre restreint géographiquement à la France ; votre adresse IP n’est alors utilisée qu’à cette seule fin de sécurité.</p>
    </section>
    <section>
      <h2>Dons et liens externes</h2>
      <p>La section solidarité propose des liens vers des associations. <strong>Nous ne collectons aucun don.</strong> En cliquant sur un bouton de don, vous êtes redirigé directement vers le site de l’association : vous quittez pourlepeuple.fr, et c’est la politique de confidentialité de cette association qui s’applique alors.</p>
    </section>
    <section>
      <h2>Aucun transfert hors Union européenne</h2>
      <p>L’ensemble du service est hébergé en France. Vos données ne sont pas transférées en dehors de l’Union européenne.</p>
    </section>
    <section>
      <h2>Vos droits (RGPD)</h2>
      <p>Comme nous ne conservons quasiment aucune donnée, ni aucune information permettant de vous identifier, nous n’avons en pratique aucun profil à votre nom. Pour toute question, ou pour exercer vos droits (accès, rectification, effacement, opposition), écrivez-nous à {{CONTACT}}.</p>
      <p>Vous disposez aussi du droit d’introduire une réclamation auprès de la <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">CNIL</a>.</p>
    </section>
    <section>
      <h2>Responsable du traitement</h2>
      <p>Le responsable du traitement est <strong>{{PUBLISHER}}</strong>, éditeur du site — {{CONTACT}}.</p>
    </section>
    <section>
      <h2>Évolution de cette politique</h2>
      <p>Cette politique peut évoluer. La date de dernière mise à jour figure en haut de page.</p>
    </section>`;
  return shell({
    title: 'Confidentialité — pour le peuple',
    description: 'Politique de confidentialité de pourlepeuple.fr : fichiers supprimés automatiquement, aucun cookie de suivi, aucune publicité, statistiques anonymes, hébergement en France.',
    canonical: `${SITE}/politique-de-confidentialite`,
    main: legalLayout('Vie privée', 'Politique de confidentialité', 'Ce que nous faisons — et surtout ne faisons pas — de vos données.', body),
    locale: 'fr',
    links: legalLinks('privacy'),
  });
}

// ── Pages légales localisées (EN) ────────────────────────────────────────────
const LEGAL_EN = {
  notice: {
    slug: 'legal-notice', kicker: 'Legal information', title: 'Legal notice', subtitle: 'Who publishes and hosts pourlepeuple.fr.',
    description: 'Legal notice for pourlepeuple.fr: a free help site (not a company or organisation), published by {{PUBLISHER}} and hosted in France.',
    body: `
    <section>
      <h2>A Free Help Site, Nothing More</h2>
      <p>pourlepeuple.fr is <strong>neither a company, nor an organisation, nor a trademark</strong>: it is simply a <strong>free help site</strong>, made available to everyone free of charge. We are here for one thing only — to <strong>help people access simple tools for free</strong>, with no ads, no tracking and no hidden agenda.</p>
    </section>
    <section>
      <h2>Site Publisher</h2>
      <p>The site <strong>pourlepeuple.fr</strong> is published by <strong>{{PUBLISHER}}</strong>.</p>
      <p>Publication director: the management of {{PUBLISHER}}.</p>
      <p>Contact: {{CONTACT}}</p>
    </section>
    <section>
      <h2>Hosting Provider</h2>
      <p>The site is hosted in France by:</p>
      {{HOSTING}}
    </section>
    <section>
      <h2>The Site and Open-Source Software</h2>
      <p>The site's code is free software under the AGPL-3.0 licence: {{SOURCE}}.</p>
      <p>pourlepeuple.fr is built on numerous <strong>free and open-source software</strong> packages (notably sharp/libvips, Ghostscript, qpdf, Tesseract, pandoc, FFmpeg, pdf-lib), used in accordance with their respective licences — a free and sovereign approach at the heart of the project.</p>
    </section>
    <section>
      <h2>Free of Charge and No Warranty</h2>
      <p>pourlepeuple.fr is <strong>entirely free</strong>, with no ads and no artificial limits. The tools are provided "as is", without warranty of any kind. You keep your original files at all times; the publisher cannot be held liable for any loss of data.</p>
    </section>
    <section>
      <h2>Propose a Tool</h2>
      <p>An idea for a tool that could help other people? Email us at {{CONTACT}}: every suggestion is welcome.</p>
    </section>
    <section>
      <h2>External Links and Donations</h2>
      <p>The site may contain links to third-party sites, in particular the donation links in the solidarity section. <strong>pourlepeuple.fr collects no donations and touches no money</strong>: these links go straight to the charities' own websites. The publisher has no control over these third-party sites and accepts no responsibility for their content or availability. Always verify for yourself before giving.</p>
    </section>
    <section>
      <h2>Personal Data</h2>
      <p>How your data is handled is detailed in our <a href="/en/privacy-policy">Privacy Policy</a>. In short: your files are deleted automatically after processing, and the site sets no tracking cookies.</p>
    </section>
    <section>
      <h2>Applicable Law</h2>
      <p>This legal notice is governed by French law. Failing an amicable settlement, the French courts shall have sole jurisdiction.</p>
    </section>`,
  },
  privacy: {
    slug: 'privacy-policy', kicker: 'Privacy', title: 'Privacy policy', subtitle: 'What we do — and above all do not do — with your data.',
    description: 'Privacy policy for pourlepeuple.fr: files deleted automatically, no tracking cookies, no ads, anonymous statistics, hosted in France.',
    body: `
    <section>
      <h2>Privacy by Default</h2>
      <p>pourlepeuple.fr is designed to be <strong>privacy-respecting by nature</strong>. We process the bare minimum of data, we sell nothing, and there are <strong>no ads and no third-party trackers</strong>. Everything is processed on our servers, in France.</p>
    </section>
    <section>
      <h2>Your Files</h2>
      <ul>
        <li>They are processed <strong>solely</strong> to perform the tool you ask for (compression, conversion, etc.).</li>
        <li>They are <strong>deleted automatically</strong>: immediately after the result is sent, and at the latest by our automatic purge (maximum retention of 30 minutes).</li>
        <li>They are <strong>never</strong> read by a human, never reused, never shared, never sent to any third-party service.</li>
        <li>No database: we keep neither your files, nor their content, nor their names.</li>
      </ul>
    </section>
    <section>
      <h2>Cookies and Trackers</h2>
      <p>For visitors to the site, <strong>we set no cookies</strong> and use <strong>no third-party analytics tools</strong> (no Google Analytics, no advertising pixel). That is why you see no cookie banner: there is no need for one.</p>
      <p>A single technical cookie is used <strong>exclusively</strong> for logging in to the private administration area (<code>/admin</code>). It does not concern visitors.</p>
    </section>
    <section>
      <h2>Anonymous Statistics</h2>
      <p>We measure traffic (number of visits, most-used tools) in an <strong>anonymous</strong> way. Your IP address is never stored in clear: it is immediately <strong>hashed with a daily salt</strong>, which makes it impossible to trace back to you. We keep only aggregated counters.</p>
      <p>If you report a problem, we keep your message, the tool and the language, <strong>without your IP address</strong>. Please do not include personal information. We delete it on request.</p>
    </section>
    <section>
      <h2>Technical and Security Logs</h2>
      <p>For the security of the service and to fight abuse (rate limiting, protection against attacks), our servers — and our hosting provider — may temporarily process your IP address in technical logs. These logs <strong>are not used for profiling</strong> and are kept for a limited time.</p>
      <p>Access to the administration area is also geographically restricted to France; in that case your IP address is used for this security purpose only.</p>
    </section>
    <section>
      <h2>Donations and External Links</h2>
      <p>The solidarity section offers links to charities. <strong>We collect no donations.</strong> When you click a donation button, you are redirected straight to the charity's website: you leave pourlepeuple.fr, and it is that charity's privacy policy that then applies.</p>
    </section>
    <section>
      <h2>No Transfer Outside the EU</h2>
      <p>The entire service is hosted in France. Your data is not transferred outside the European Union.</p>
    </section>
    <section>
      <h2>Your Rights (GDPR)</h2>
      <p>Since we keep almost no data, nor any information that could identify you, we have in practice no profile in your name. For any question, or to exercise your rights (access, rectification, erasure, objection), email us at {{CONTACT}}.</p>
      <p>You also have the right to lodge a complaint with the <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">French data protection authority, the CNIL</a>.</p>
    </section>
    <section>
      <h2>Data Controller</h2>
      <p>The data controller is <strong>{{PUBLISHER}}</strong>, the site's publisher — {{CONTACT}}.</p>
    </section>
    <section>
      <h2>Changes to This Policy</h2>
      <p>This policy may evolve. The last-updated date is shown at the top of the page.</p>
    </section>`,
  },
};
function renderLegalEn(which: 'notice' | 'privacy'): string {
  const p = LEGAL_EN[which];
  return shell({
    title: `${p.title} — ${SITE_NAME.en}`,
    description: completerInstance(p.description),
    canonical: `${SITE}/en/${p.slug}`,
    main: legalLayout(p.kicker, p.title, p.subtitle, p.body, 'Last updated: 20 August 2026'),
    locale: 'en',
    links: legalLinks(which),
  });
}

const LEGAL_ES = {
  notice: {
    slug: 'aviso-legal', kicker: 'Información legal', title: 'Aviso legal', subtitle: 'Quién edita y aloja pourlepeuple.fr.',
    description: 'Aviso legal de pourlepeuple.fr: un sitio de ayuda gratuito (ni empresa ni organización), editado por {{PUBLISHER}} y alojado en Francia.',
    body: `
    <section>
      <h2>Un sitio de ayuda, nada más</h2>
      <p>pourlepeuple.fr no es <strong>ni una empresa, ni una organización, ni una marca</strong>: es simplemente un <strong>sitio de ayuda</strong>, puesto a disposición de todos de forma gratuita. Estamos aquí para una sola cosa: <strong>ayudar a las personas a acceder a herramientas sencillas, gratis</strong>, sin publicidad, sin rastreo y sin segundas intenciones.</p>
    </section>
    <section>
      <h2>Editor del sitio</h2>
      <p>El sitio <strong>pourlepeuple.fr</strong> está editado por <strong>{{PUBLISHER}}</strong>.</p>
      <p>Director de la publicación: la dirección de {{PUBLISHER}}.</p>
      <p>Contacto: {{CONTACT}}</p>
    </section>
    <section>
      <h2>Alojamiento</h2>
      <p>El sitio está alojado en Francia por:</p>
      {{HOSTING}}
    </section>
    <section>
      <h2>El sitio y el software libre</h2>
      <p>El código del sitio es software libre con licencia AGPL-3.0: {{SOURCE}}.</p>
      <p>pourlepeuple.fr se apoya en numeroso <strong>software libre</strong> (en particular sharp/libvips, Ghostscript, qpdf, Tesseract, pandoc, FFmpeg, pdf-lib), utilizado conforme a sus respectivas licencias: un enfoque libre y soberano en el corazón del proyecto.</p>
    </section>
    <section>
      <h2>Gratuito y sin garantía</h2>
      <p>pourlepeuple.fr es <strong>totalmente gratuito</strong>, sin publicidad ni límites artificiales. Las herramientas se ofrecen «tal cual», sin garantía de ningún tipo. Usted conserva en todo momento sus archivos originales; el editor no podrá ser considerado responsable de una eventual pérdida de datos.</p>
    </section>
    <section>
      <h2>Proponer una herramienta</h2>
      <p>¿Tiene una idea de herramienta que podría ayudar a otras personas? Escríbanos a {{CONTACT}}: toda propuesta es bienvenida.</p>
    </section>
    <section>
      <h2>Enlaces externos y donaciones</h2>
      <p>El sitio puede contener enlaces a sitios de terceros, en particular los enlaces de donación de la sección solidaria. <strong>pourlepeuple.fr no recauda ninguna donación ni recibe dinero alguno</strong>: estos enlaces conducen directamente al sitio de las asociaciones. El editor no ejerce ningún control sobre estos sitios de terceros y declina toda responsabilidad respecto a su contenido y a su disponibilidad. Verifique siempre por usted mismo antes de donar.</p>
    </section>
    <section>
      <h2>Datos personales</h2>
      <p>El tratamiento de sus datos se detalla en nuestra <a href="/es/privacidad">Política de privacidad</a>. En resumen: sus archivos se eliminan automáticamente tras el procesamiento, y el sitio no instala ninguna cookie de seguimiento.</p>
    </section>
    <section>
      <h2>Ley aplicable</h2>
      <p>El presente aviso legal se rige por el derecho francés. A falta de resolución amistosa, los tribunales franceses serán los únicos competentes.</p>
    </section>`,
  },
  privacy: {
    slug: 'privacidad', kicker: 'Privacidad', title: 'Política de privacidad', subtitle: 'Lo que hacemos —y sobre todo lo que no hacemos— con tus datos.',
    description: 'Política de privacidad de pourlepeuple.fr: archivos eliminados automáticamente, sin cookies de seguimiento, sin publicidad, estadísticas anónimas, alojado en Francia.',
    body: `
    <section>
      <h2>Privacidad por defecto</h2>
      <p>pourlepeuple.fr está diseñado para ser <strong>respetuoso con su privacidad por naturaleza</strong>. Tratamos el mínimo estricto de datos, no revendemos nada, y no hay <strong>ninguna publicidad ni ningún rastreador de terceros</strong>. Todo se procesa en nuestros servidores, en Francia.</p>
    </section>
    <section>
      <h2>Tus archivos</h2>
      <ul>
        <li>Se procesan <strong>únicamente</strong> para realizar la herramienta que usted solicita (compresión, conversión, etc.).</li>
        <li>Se <strong>eliminan automáticamente</strong>: inmediatamente después del envío del resultado, y a más tardar mediante nuestra purga automática (retención máxima de 30 minutos).</li>
        <li><strong>Nunca</strong> los lee una persona, nunca se reutilizan, nunca se comparten, nunca se envían a un servicio de terceros.</li>
        <li>Sin base de datos: no conservamos ni sus archivos, ni su contenido, ni sus nombres.</li>
      </ul>
    </section>
    <section>
      <h2>Cookies y rastreadores</h2>
      <p>Para los visitantes del sitio, <strong>no instalamos ninguna cookie</strong> y no utilizamos <strong>ninguna herramienta de medición de audiencia de terceros</strong> (ni Google Analytics, ni píxel publicitario). Por eso no ve ningún aviso de cookies: no hace falta.</p>
      <p>Una única cookie técnica se utiliza <strong>exclusivamente</strong> para la conexión al área de administración privada (<code>/admin</code>). No afecta a los visitantes.</p>
    </section>
    <section>
      <h2>Estadísticas anónimas</h2>
      <p>Medimos la afluencia (número de visitas, herramientas más utilizadas) de forma <strong>anónima</strong>. Su dirección IP nunca se almacena en claro: se <strong>transforma inmediatamente mediante hash con una sal diaria</strong>, lo que hace imposible remontarse hasta usted. Solo conservamos contadores agregados.</p>
      <p>Si nos comunica un problema, conservamos su mensaje, la herramienta y el idioma, <strong>sin su dirección IP</strong>. No incluya información personal. Lo eliminamos si lo solicita.</p>
    </section>
    <section>
      <h2>Registros técnicos y de seguridad</h2>
      <p>Para la seguridad del servicio y la lucha contra los abusos (limitación de velocidad, protección frente a ataques), nuestros servidores —y nuestro proveedor de alojamiento— pueden tratar temporalmente su dirección IP en registros técnicos. Estos registros <strong>no sirven para la elaboración de perfiles</strong> y se conservan de forma limitada.</p>
      <p>El acceso al área de administración está además restringido geográficamente a Francia; su dirección IP se utiliza entonces únicamente con ese fin de seguridad.</p>
    </section>
    <section>
      <h2>Donaciones y enlaces externos</h2>
      <p>La sección solidaria ofrece enlaces a asociaciones. <strong>No recaudamos ninguna donación.</strong> Al hacer clic en un botón de donación, se le redirige directamente al sitio de la asociación: usted abandona pourlepeuple.fr, y es la política de privacidad de esa asociación la que se aplica entonces.</p>
    </section>
    <section>
      <h2>Sin transferencia fuera de la UE</h2>
      <p>La totalidad del servicio está alojada en Francia. Sus datos no se transfieren fuera de la Unión Europea.</p>
    </section>
    <section>
      <h2>Tus derechos (RGPD)</h2>
      <p>Como no conservamos prácticamente ningún dato, ni ninguna información que permita identificarle, en la práctica no tenemos ningún perfil a su nombre. Para cualquier pregunta, o para ejercer sus derechos (acceso, rectificación, supresión, oposición), escríbanos a {{CONTACT}}.</p>
      <p>También dispone del derecho a presentar una reclamación ante la <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">CNIL</a>, la autoridad francesa de protección de datos.</p>
    </section>
    <section>
      <h2>Responsable del tratamiento</h2>
      <p>El responsable del tratamiento es <strong>{{PUBLISHER}}</strong>, editor del sitio — {{CONTACT}}.</p>
    </section>
    <section>
      <h2>Cambios en esta política</h2>
      <p>Esta política puede evolucionar. La fecha de última actualización figura en la parte superior de la página.</p>
    </section>`,
  },
};
function renderLegalEs(which: 'notice' | 'privacy'): string {
  const p = LEGAL_ES[which];
  return shell({
    title: `${p.title} — ${SITE_NAME.es}`,
    description: completerInstance(p.description),
    canonical: `${SITE}/es/${p.slug}`,
    main: legalLayout(p.kicker, p.title, p.subtitle, p.body, 'Última actualización: 20 de agosto de 2026'),
    locale: 'es',
    links: legalLinks(which),
  });
}

// ── Rendus localisés (Z5) ────────────────────────────────────────────────────

// ── Pages légales localisées (AR) ─────────────────────────────────────────────
const LEGAL_AR = {
  "notice": {
    "slug": "ishaar-qanuni",
    "kicker": "معلومات قانونية",
    "title": "إشعار قانوني",
    "subtitle": "من ينشر ويستضيف pourlepeuple.fr.",
    "description": "إشعار قانوني لموقع pourlepeuple.fr: موقع مساعدة مجاني (ليس شركة ولا منظمة)، ينشره {{PUBLISHER}} ويُستضاف في فرنسا.",
    "body": "\n    <section>\n      <h2>موقع مساعدة مجاني، لا أكثر</h2>\n      <p>إن pourlepeuple.fr <strong>ليس شركة ولا منظمة ولا علامة تجارية</strong>: إنه ببساطة <strong>موقع مساعدة مجاني</strong>، متاح للجميع دون مقابل. نحن هنا لهدف واحد فقط — وهو <strong>مساعدة الناس على الوصول إلى أدوات بسيطة مجاناً</strong>، دون إعلانات ودون تتبّع ودون أي غرض خفيّ.</p>\n    </section>\n    <section>\n      <h2>ناشر الموقع</h2>\n      <p>يُنشر موقع <strong>pourlepeuple.fr</strong> من قِبل <strong>{{PUBLISHER}}</strong>.</p>\n      <p>مدير النشر: إدارة {{PUBLISHER}}.</p>\n      <p>للتواصل: {{CONTACT}}</p>\n    </section>\n    <section>\n      <h2>مزوّد الاستضافة</h2>\n      <p>يُستضاف الموقع في فرنسا بواسطة:</p>\n      {{HOSTING}}\n    </section>\n    <section>\n      <h2>الموقع والبرمجيات مفتوحة المصدر</h2>\n      <p>شيفرة الموقع برنامج حرّ بموجب رخصة AGPL-3.0: {{SOURCE}}.</p>\n      <p>بُني pourlepeuple.fr على العديد من حِزم <strong>البرمجيات الحرة ومفتوحة المصدر</strong> (لا سيما sharp/libvips وGhostscript وqpdf وTesseract وpandoc وFFmpeg وpdf-lib)، المستخدمة وفقاً لرُخصها الخاصة — وهو نهج حرّ وسيادي في صميم المشروع.</p>\n    </section>\n    <section>\n      <h2>مجاني ودون أي ضمان</h2>\n      <p>إن pourlepeuple.fr <strong>مجاني بالكامل</strong>، دون إعلانات ودون قيود مصطنعة. تُقدَّم الأدوات \"كما هي\"، دون أي ضمان من أي نوع. تحتفظ بملفاتك الأصلية في جميع الأوقات؛ ولا يمكن تحميل الناشر أي مسؤولية عن فقدان البيانات.</p>\n    </section>\n    <section>\n      <h2>اقترح أداة</h2>\n      <p>هل لديك فكرة لأداة قد تساعد أشخاصاً آخرين؟ راسلنا على {{CONTACT}}: كل اقتراح مُرحَّب به.</p>\n    </section>\n    <section>\n      <h2>الروابط الخارجية والتبرعات</h2>\n      <p>قد يحتوي الموقع على روابط لمواقع خارجية، لا سيما روابط التبرع في قسم التضامن. <strong>إن pourlepeuple.fr لا يجمع أي تبرعات ولا يتعامل مع أي أموال</strong>: تؤدي هذه الروابط مباشرةً إلى المواقع الرسمية للجمعيات الخيرية. ولا يملك الناشر أي سيطرة على هذه المواقع الخارجية ولا يتحمّل أي مسؤولية عن محتواها أو توافرها. تحقّق دائماً بنفسك قبل التبرع.</p>\n    </section>\n    <section>\n      <h2>البيانات الشخصية</h2>\n      <p>كيفية التعامل مع بياناتك مفصّلة في <a href=\"/ar/siyasat-khususiya\">سياسة الخصوصية</a> الخاصة بنا. باختصار: تُحذَف ملفاتك تلقائياً بعد المعالجة، ولا يضع الموقع أي ملفات تعريف ارتباط للتتبّع.</p>\n    </section>\n    <section>\n      <h2>القانون المُطبَّق</h2>\n      <p>يخضع هذا الإشعار القانوني للقانون الفرنسي. وفي حال تعذّر التسوية الوديّة، تكون المحاكم الفرنسية وحدها صاحبة الاختصاص.</p>\n    </section>"
  },
  "privacy": {
    "slug": "siyasat-khususiya",
    "kicker": "الخصوصية",
    "title": "سياسة الخصوصية",
    "subtitle": "ما نفعله — وقبل كل شيء ما لا نفعله — ببياناتك.",
    "description": "سياسة الخصوصية لموقع pourlepeuple.fr: تُحذَف الملفات تلقائياً، دون ملفات تتبّع، دون إعلانات، إحصاءات مجهولة الهوية، يُستضاف في فرنسا.",
    "body": "\n    <section>\n      <h2>الخصوصية بشكل افتراضي</h2>\n      <p>صُمِّم pourlepeuple.fr ليكون <strong>محترماً للخصوصية بطبيعته</strong>. نعالج الحد الأدنى من البيانات، ولا نبيع شيئاً، ولا توجد <strong>أي إعلانات ولا أدوات تتبّع خارجية</strong>. تُعالَج كل البيانات على خوادمنا، في فرنسا.</p>\n    </section>\n    <section>\n      <h2>ملفاتك</h2>\n      <ul>\n        <li>تُعالَج <strong>حصراً</strong> لتنفيذ الأداة التي تطلبها (الضغط، التحويل، إلخ).</li>\n        <li>تُحذَف <strong>تلقائياً</strong>: فور إرسال النتيجة، وفي أقصى الأحوال عبر التنظيف التلقائي لدينا (مدة احتفاظ قصوى تبلغ 30 دقيقة).</li>\n        <li><strong>لا</strong> يقرؤها إنسان أبداً، ولا يُعاد استخدامها، ولا تُشارَك، ولا تُرسَل إلى أي خدمة خارجية.</li>\n        <li>لا قاعدة بيانات: لا نحتفظ بملفاتك، ولا بمحتواها، ولا بأسمائها.</li>\n      </ul>\n    </section>\n    <section>\n      <h2>ملفات تعريف الارتباط وأدوات التتبّع</h2>\n      <p>بالنسبة لزوّار الموقع، <strong>لا نضع أي ملفات تعريف ارتباط</strong> ولا نستخدم <strong>أي أدوات تحليل خارجية</strong> (لا Google Analytics، ولا بكسل إعلاني). ولهذا السبب لا ترى أي شريط لملفات تعريف الارتباط: لا حاجة إليه.</p>\n      <p>يُستخدَم ملف تعريف ارتباط تقني واحد <strong>حصراً</strong> لتسجيل الدخول إلى منطقة الإدارة الخاصة (<code>/admin</code>). وهو لا يخصّ الزوّار.</p>\n    </section>\n    <section>\n      <h2>إحصاءات مجهولة الهوية</h2>\n      <p>نقيس حركة الزيارات (عدد الزيارات، الأدوات الأكثر استخداماً) بطريقة <strong>مجهولة الهوية</strong>. لا يُخزَّن عنوان IP الخاص بك بصيغة واضحة أبداً: بل يُجزَّأ فوراً <strong>عبر تجزئة بمِلح يومي</strong>، ما يجعل تتبّعه إليك مستحيلاً. ولا نحتفظ سوى بعدّادات مُجمَّعة.</p>\n      <p>إذا أبلغتنا عن مشكلة، فإننا نحتفظ برسالتك وبالأداة واللغة المعنيتين، <strong>دون عنوان IP الخاص بك</strong>. لا تُدرج فيها معلومات شخصية. ونحذفها عند الطلب.</p>\n    </section>\n    <section>\n      <h2>السجلات التقنية والأمنية</h2>\n      <p>من أجل أمان الخدمة ومكافحة إساءة الاستخدام (الحدّ من معدّل الطلبات، الحماية من الهجمات)، قد تعالج خوادمنا — ومزوّد الاستضافة لدينا — عنوان IP الخاص بك مؤقتاً في السجلات التقنية. هذه السجلات <strong>لا تُستخدَم لإنشاء ملفات تعريفية</strong> وتُحفَظ لمدة محدودة.</p>\n      <p>كما أن الوصول إلى منطقة الإدارة مقيّد جغرافياً بفرنسا؛ وفي تلك الحالة يُستخدَم عنوان IP الخاص بك لهذا الغرض الأمني فقط.</p>\n    </section>\n    <section>\n      <h2>التبرعات والروابط الخارجية</h2>\n      <p>يقدّم قسم التضامن روابط لجمعيات خيرية. <strong>نحن لا نجمع أي تبرعات.</strong> عندما تنقر زرّ التبرع، تُحوَّل مباشرةً إلى موقع الجمعية الخيرية: فتغادر pourlepeuple.fr، ومن ثَمّ تُطبَّق سياسة الخصوصية الخاصة بتلك الجمعية.</p>\n    </section>\n    <section>\n      <h2>لا نقل خارج الاتحاد الأوروبي</h2>\n      <p>تُستضاف الخدمة بأكملها في فرنسا. ولا تُنقَل بياناتك خارج الاتحاد الأوروبي.</p>\n    </section>\n    <section>\n      <h2>حقوقك (RGPD)</h2>\n      <p>بما أننا لا نحتفظ تقريباً بأي بيانات، ولا بأي معلومات قد تتعرّف إليك، فليس لدينا عملياً أي ملف تعريفي باسمك. لأي سؤال، أو لممارسة حقوقك (الوصول، التصحيح، المحو، الاعتراض)، راسلنا على {{CONTACT}}.</p>\n      <p>كما يحق لك تقديم شكوى إلى <a href=\"https://www.cnil.fr\" target=\"_blank\" rel=\"noopener noreferrer\">الهيئة الفرنسية لحماية البيانات، CNIL</a>.</p>\n    </section>\n    <section>\n      <h2>مسؤول المعالجة</h2>\n      <p>مسؤول المعالجة هو <strong>{{PUBLISHER}}</strong>، ناشر الموقع — {{CONTACT}}.</p>\n    </section>\n    <section>\n      <h2>التعديلات على هذه السياسة</h2>\n      <p>قد تتطوّر هذه السياسة. ويُعرَض تاريخ آخر تحديث في أعلى الصفحة.</p>\n    </section>"
  }
};
function renderLegalAr(which: 'notice' | 'privacy'): string {
  const p = LEGAL_AR[which];
  return shell({
    title: `${p.title} — ${SITE_NAME.ar}`,
    description: completerInstance(p.description),
    canonical: `${SITE}/ar/${p.slug}`,
    main: legalLayout(p.kicker, p.title, p.subtitle, p.body, 'آخر تحديث: 20 أغسطس 2026'),
    locale: 'ar',
    links: legalLinks(which),
  });
}


// ── Pages légales localisées (ZH) ─────────────────────────────────────────────
const LEGAL_ZH = {
  "notice": {
    "slug": "falu-shengming",
    "kicker": "法律信息",
    "title": "法律声明",
    "subtitle": "pourlepeuple.fr 的发布方与托管方。",
    "description": "pourlepeuple.fr 的法律声明：这是一个免费帮助网站（并非公司或组织），由 {{PUBLISHER}} 发布，托管于法国。",
    "body": "\n    <section>\n      <h2>仅仅是一个免费帮助网站</h2>\n      <p>pourlepeuple.fr <strong>既不是公司，也不是组织，更不是商标</strong>：它只是一个<strong>免费帮助网站</strong>，免费向所有人提供。我们只做一件事——<strong>帮助人们免费使用简单的工具</strong>，没有广告，没有跟踪，也没有任何隐藏的意图。</p>\n    </section>\n    <section>\n      <h2>网站发布方</h2>\n      <p>网站 <strong>pourlepeuple.fr</strong> 由 <strong>{{PUBLISHER}}</strong> 发布。</p>\n      <p>出版总监：{{PUBLISHER}} 的管理层。</p>\n      <p>联系方式：{{CONTACT}}</p>\n    </section>\n    <section>\n      <h2>托管服务商</h2>\n      <p>本网站托管于法国，托管方为：</p>\n      {{HOSTING}}\n    </section>\n    <section>\n      <h2>本网站与开源软件</h2>\n      <p>本网站的代码是采用 AGPL-3.0 许可证的自由软件：{{SOURCE}}。</p>\n      <p>pourlepeuple.fr 基于众多<strong>自由开源软件</strong>构建（特别是 sharp/libvips、Ghostscript、qpdf、Tesseract、pandoc、FFmpeg、pdf-lib），并依照各自的许可协议使用——自由而自主，正是本项目的核心理念。</p>\n    </section>\n    <section>\n      <h2>免费且不提供任何保证</h2>\n      <p>pourlepeuple.fr <strong>完全免费</strong>，没有广告，也没有人为的限制。这些工具按“现状”提供，不附带任何形式的保证。您始终保留自己的原始文件；对于任何数据丢失，发布方概不负责。</p>\n    </section>\n    <section>\n      <h2>建议一个工具</h2>\n      <p>有没有什么工具的想法可以帮到其他人？请发邮件至 {{CONTACT}}：我们欢迎任何建议。</p>\n    </section>\n    <section>\n      <h2>外部链接与捐赠</h2>\n      <p>本网站可能包含指向第三方网站的链接，尤其是互助板块中的捐赠链接。<strong>pourlepeuple.fr 不收取任何捐赠，也不经手任何款项</strong>：这些链接会直接跳转至慈善机构自己的网站。发布方无法控制这些第三方网站，对其内容或可用性不承担任何责任。捐赠前请务必自行核实。</p>\n    </section>\n    <section>\n      <h2>个人数据</h2>\n      <p>关于您的数据如何被处理，详见我们的<a href=\"/zh/yinsi-zhengce\">隐私政策</a>。简而言之：您的文件在处理后会被自动删除，本网站不设置任何跟踪 Cookie。</p>\n    </section>\n    <section>\n      <h2>适用法律</h2>\n      <p>本法律声明受法国法律管辖。如无法友好解决，法国法院拥有唯一管辖权。</p>\n    </section>"
  },
  "privacy": {
    "slug": "yinsi-zhengce",
    "kicker": "隐私",
    "title": "隐私政策",
    "subtitle": "我们对您的数据所做的——以及尤其不会做的事情。",
    "description": "pourlepeuple.fr 的隐私政策：文件自动删除，无跟踪 Cookie，无广告，匿名统计，托管于法国。",
    "body": "\n    <section>\n      <h2>默认尊重隐私</h2>\n      <p>pourlepeuple.fr 在设计上就<strong>天然尊重隐私</strong>。我们只处理最低限度的数据，不出售任何信息，<strong>没有广告，也没有第三方跟踪器</strong>。一切都在我们位于法国的服务器上处理。</p>\n    </section>\n    <section>\n      <h2>您的文件</h2>\n      <ul>\n        <li>它们<strong>仅</strong>用于执行您所请求的工具功能（压缩、转换等）。</li>\n        <li>它们会被<strong>自动删除</strong>：在结果发送后立即删除，并且最迟会由我们的自动清理机制删除（最长保留 30 分钟）。</li>\n        <li>它们<strong>绝不</strong>会被人工读取，绝不会被再次使用，绝不会被分享，也绝不会被发送给任何第三方服务。</li>\n        <li>无数据库：我们既不保留您的文件，也不保留其内容或名称。</li>\n      </ul>\n    </section>\n    <section>\n      <h2>Cookie 与跟踪器</h2>\n      <p>对于网站访客，<strong>我们不设置任何 Cookie</strong>，也不使用<strong>任何第三方分析工具</strong>（没有 Google Analytics，没有广告像素）。这就是为什么您看不到 Cookie 横幅：因为根本不需要。</p>\n      <p>仅有一个技术性 Cookie，<strong>专门</strong>用于登录私有的管理后台（<code>/admin</code>）。它与访客无关。</p>\n    </section>\n    <section>\n      <h2>匿名统计</h2>\n      <p>我们以<strong>匿名</strong>方式统计访问量（访问次数、最常用的工具）。您的 IP 地址绝不会以明文形式存储：它会立即<strong>使用每日盐值进行哈希处理</strong>，从而无法追溯到您本人。我们只保留汇总后的计数。</p>\n      <p>如果您向我们反馈问题，我们会保留您的留言以及相关的工具和语言，<strong>但不保留您的 IP 地址</strong>。请勿填写个人信息。我们会应您的要求将其删除。</p>\n    </section>\n    <section>\n      <h2>技术与安全日志</h2>\n      <p>为了服务的安全以及打击滥用（速率限制、防御攻击），我们的服务器——以及我们的托管服务商——可能会在技术日志中临时处理您的 IP 地址。这些日志<strong>不会用于画像分析</strong>，并且只保留有限的时间。</p>\n      <p>对管理后台的访问还在地域上仅限于法国；在这种情况下，您的 IP 地址仅用于此项安全目的。</p>\n    </section>\n    <section>\n      <h2>捐赠与外部链接</h2>\n      <p>互助板块提供指向慈善机构的链接。<strong>我们不收取任何捐赠。</strong>当您点击捐赠按钮时，您会被直接重定向至慈善机构的网站：您将离开 pourlepeuple.fr，此后适用的是该慈善机构的隐私政策。</p>\n    </section>\n    <section>\n      <h2>不向欧盟以外转移数据</h2>\n      <p>整个服务托管于法国。您的数据不会被转移至欧盟以外。</p>\n    </section>\n    <section>\n      <h2>您的权利（GDPR）</h2>\n      <p>由于我们几乎不保留任何数据，也不保留任何可以识别您身份的信息，因此实际上我们没有任何以您名义建立的档案。如有任何疑问，或要行使您的权利（访问、更正、删除、反对），请发邮件至 {{CONTACT}}。</p>\n      <p>您也有权向<a href=\"https://www.cnil.fr\" target=\"_blank\" rel=\"noopener noreferrer\">法国数据保护机构 CNIL</a> 提出投诉。</p>\n    </section>\n    <section>\n      <h2>数据控制者</h2>\n      <p>数据控制者为<strong>{{PUBLISHER}}</strong>，即本网站的发布方——{{CONTACT}}。</p>\n    </section>\n    <section>\n      <h2>本政策的变更</h2>\n      <p>本政策可能会有所调整。最近更新日期显示在页面顶部。</p>\n    </section>"
  }
};
function renderLegalZh(which: 'notice' | 'privacy'): string {
  const p = LEGAL_ZH[which];
  return shell({
    title: `${p.title} — ${SITE_NAME.zh}`,
    description: completerInstance(p.description),
    canonical: `${SITE}/zh/${p.slug}`,
    main: legalLayout(p.kicker, p.title, p.subtitle, p.body, "最后更新：2026年8月20日"),
    locale: 'zh',
    links: legalLinks(which),
  });
}


// ── Pages légales localisées (TR) ─────────────────────────────────────────────
const LEGAL_TR = {
  "notice": {
    "slug": "yasal-bildirim",
    "kicker": "Yasal bilgiler",
    "title": "Yasal bildirim",
    "subtitle": "pourlepeuple.fr sitesini kimin yayımladığı ve barındırdığı.",
    "description": "pourlepeuple.fr yasal bildirimi: ücretsiz yardım sitesi (şirket veya kuruluş değil), {{PUBLISHER}} yayımlar, Fransa'da barındırılır.",
    "body": "\n    <section>\n      <h2>Sadece Ücretsiz Bir Yardım Sitesi, Başka Bir Şey Değil</h2>\n      <p>pourlepeuple.fr <strong>ne bir şirket, ne bir kuruluş, ne de bir ticari markadır</strong>: yalnızca herkese ücretsiz olarak sunulan <strong>ücretsiz bir yardım sitesidir</strong>. Tek bir amaç için buradayız — <strong>insanların basit araçlara ücretsiz erişmesine yardımcı olmak</strong>, reklam yok, takip yok ve gizli bir niyet yok.</p>\n    </section>\n    <section>\n      <h2>Site Yayımcısı</h2>\n      <p><strong>pourlepeuple.fr</strong> sitesi <strong>{{PUBLISHER}}</strong> tarafından yayımlanmaktadır.</p>\n      <p>Yayın yönetmeni: {{PUBLISHER}} yönetimi.</p>\n      <p>İletişim: {{CONTACT}}</p>\n    </section>\n    <section>\n      <h2>Barındırma Sağlayıcısı</h2>\n      <p>Site Fransa'da şu kuruluş tarafından barındırılmaktadır:</p>\n      {{HOSTING}}\n    </section>\n    <section>\n      <h2>Site ve Açık Kaynaklı Yazılımlar</h2>\n      <p>Sitenin kodu, AGPL-3.0 lisanslı özgür bir yazılımdır: {{SOURCE}}.</p>\n      <p>pourlepeuple.fr çok sayıda <strong>özgür ve açık kaynaklı yazılım</strong> paketi (özellikle sharp/libvips, Ghostscript, qpdf, Tesseract, pandoc, FFmpeg, pdf-lib) üzerine kurulmuştur ve bunlar ilgili lisanslarına uygun olarak kullanılmaktadır — projenin merkezinde yer alan özgür ve egemen bir yaklaşım.</p>\n    </section>\n    <section>\n      <h2>Ücretsiz ve Garantisiz</h2>\n      <p>pourlepeuple.fr <strong>tamamen ücretsizdir</strong>, reklam ve yapay sınırlamalar içermez. Araçlar \"olduğu gibi\" sunulur, hiçbir türde garanti verilmez. Orijinal dosyalarınız her zaman sizde kalır; yayımcı herhangi bir veri kaybından sorumlu tutulamaz.</p>\n    </section>\n    <section>\n      <h2>Bir Araç Önerin</h2>\n      <p>Başka insanlara yardımcı olabilecek bir araç fikriniz mi var? Bize {{CONTACT}} adresinden e-posta gönderin: her öneri memnuniyetle karşılanır.</p>\n    </section>\n    <section>\n      <h2>Harici Bağlantılar ve Bağışlar</h2>\n      <p>Site, üçüncü taraf sitelere bağlantılar içerebilir, özellikle dayanışma bölümündeki bağış bağlantıları. <strong>pourlepeuple.fr hiçbir bağış toplamaz ve hiçbir paraya dokunmaz</strong>: bu bağlantılar doğrudan yardım kuruluşlarının kendi web sitelerine gider. Yayımcının bu üçüncü taraf siteler üzerinde hiçbir kontrolü yoktur ve içerikleri veya erişilebilirlikleri konusunda hiçbir sorumluluk kabul etmez. Bağış yapmadan önce daima kendiniz doğrulayın.</p>\n    </section>\n    <section>\n      <h2>Kişisel Veriler</h2>\n      <p>Verilerinizin nasıl işlendiği <a href=\"/tr/gizlilik-politikasi\">Gizlilik Politikamızda</a> ayrıntılı olarak açıklanmıştır. Kısaca: dosyalarınız işlemden sonra otomatik olarak silinir ve site hiçbir takip çerezi kullanmaz.</p>\n    </section>\n    <section>\n      <h2>Uygulanacak Hukuk</h2>\n      <p>Bu yasal bildirim Fransız hukukuna tabidir. Dostane bir çözüm bulunamaması durumunda, münhasıran Fransız mahkemeleri yetkili olacaktır.</p>\n    </section>"
  },
  "privacy": {
    "slug": "gizlilik-politikasi",
    "kicker": "Gizlilik",
    "title": "Gizlilik politikası",
    "subtitle": "Verilerinizle ne yaptığımız — ve her şeyden önce ne yapmadığımız.",
    "description": "pourlepeuple.fr için gizlilik politikası: dosyalar otomatik olarak silinir, takip çerezi yok, reklam yok, anonim istatistikler, Fransa'da barındırılır.",
    "body": "\n    <section>\n      <h2>Varsayılan Olarak Gizlilik</h2>\n      <p>pourlepeuple.fr <strong>doğası gereği gizliliğe saygılı</strong> olacak şekilde tasarlanmıştır. Asgari düzeyde veri işleriz, hiçbir şey satmayız ve <strong>reklam ile üçüncü taraf takip araçları yoktur</strong>. Her şey Fransa'daki sunucularımızda işlenir.</p>\n    </section>\n    <section>\n      <h2>Dosyalarınız</h2>\n      <ul>\n        <li>İstediğiniz aracı (sıkıştırma, dönüştürme vb.) gerçekleştirmek için <strong>yalnızca</strong> işlenir.</li>\n        <li><strong>Otomatik olarak silinir</strong>: sonuç gönderildikten hemen sonra ve en geç otomatik temizleme işlemimizle (en fazla 30 dakika saklama süresi).</li>\n        <li><strong>Asla</strong> bir insan tarafından okunmaz, asla yeniden kullanılmaz, asla paylaşılmaz, asla herhangi bir üçüncü taraf hizmetine gönderilmez.</li>\n        <li>Veritabanı yok: ne dosyalarınızı, ne içeriklerini, ne de adlarını saklarız.</li>\n      </ul>\n    </section>\n    <section>\n      <h2>Çerezler ve Takip Araçları</h2>\n      <p>Site ziyaretçileri için <strong>hiçbir çerez yerleştirmeyiz</strong> ve <strong>hiçbir üçüncü taraf analiz aracı kullanmayız</strong> (Google Analytics yok, reklam pikseli yok). Bu nedenle hiçbir çerez bildirimi görmezsiniz: buna gerek yoktur.</p>\n      <p>Tek bir teknik çerez <strong>yalnızca</strong> özel yönetim alanına (<code>/admin</code>) giriş yapmak için kullanılır. Bu, ziyaretçileri ilgilendirmez.</p>\n    </section>\n    <section>\n      <h2>Anonim İstatistikler</h2>\n      <p>Trafiği (ziyaret sayısı, en çok kullanılan araçlar) <strong>anonim</strong> bir şekilde ölçeriz. IP adresiniz asla açık olarak saklanmaz: derhal <strong>günlük bir tuz değeriyle özetlenir (hash)</strong>, bu da sizi geriye doğru izlemeyi imkânsız kılar. Yalnızca toplu sayaçları saklarız.</p>\n      <p>Bize bir sorun bildirirseniz mesajınızı, ilgili aracı ve dili <strong>IP adresiniz olmadan</strong> saklarız. Lütfen kişisel bilgi yazmayın. Talep üzerine sileriz.</p>\n    </section>\n    <section>\n      <h2>Teknik ve Güvenlik Kayıtları</h2>\n      <p>Hizmetin güvenliği ve kötüye kullanımla mücadele için (hız sınırlaması, saldırılara karşı koruma), sunucularımız — ve barındırma sağlayıcımız — IP adresinizi teknik kayıtlarda geçici olarak işleyebilir. Bu kayıtlar <strong>profil oluşturmak için kullanılmaz</strong> ve sınırlı bir süre saklanır.</p>\n      <p>Yönetim alanına erişim ayrıca coğrafi olarak Fransa ile sınırlıdır; bu durumda IP adresiniz yalnızca bu güvenlik amacıyla kullanılır.</p>\n    </section>\n    <section>\n      <h2>Bağışlar ve Harici Bağlantılar</h2>\n      <p>Dayanışma bölümü, yardım kuruluşlarına bağlantılar sunar. <strong>Hiçbir bağış toplamayız.</strong> Bir bağış düğmesine tıkladığınızda doğrudan yardım kuruluşunun web sitesine yönlendirilirsiniz: pourlepeuple.fr sitesinden ayrılırsınız ve bundan sonra o yardım kuruluşunun gizlilik politikası geçerli olur.</p>\n    </section>\n    <section>\n      <h2>AB Dışına Aktarım Yok</h2>\n      <p>Hizmetin tamamı Fransa'da barındırılmaktadır. Verileriniz Avrupa Birliği dışına aktarılmaz.</p>\n    </section>\n    <section>\n      <h2>Haklarınız (GDPR)</h2>\n      <p>Neredeyse hiç veri, ne de sizi tanımlayabilecek herhangi bir bilgi sakladığımız için, pratikte adınıza kayıtlı bir profilimiz yoktur. Her türlü soru için veya haklarınızı (erişim, düzeltme, silme, itiraz) kullanmak için bize {{CONTACT}} adresinden e-posta gönderin.</p>\n      <p>Ayrıca <a href=\"https://www.cnil.fr\" target=\"_blank\" rel=\"noopener noreferrer\">Fransız veri koruma kurumu CNIL</a> nezdinde şikâyette bulunma hakkına da sahipsiniz.</p>\n    </section>\n    <section>\n      <h2>Veri Sorumlusu</h2>\n      <p>Veri sorumlusu, sitenin yayımcısı olan <strong>{{PUBLISHER}}</strong>'dir — {{CONTACT}}.</p>\n    </section>\n    <section>\n      <h2>Bu Politikadaki Değişiklikler</h2>\n      <p>Bu politika değişebilir. Son güncelleme tarihi sayfanın üst kısmında gösterilir.</p>\n    </section>"
  }
};
function renderLegalTr(which: 'notice' | 'privacy'): string {
  const p = LEGAL_TR[which];
  return shell({
    title: `${p.title} — ${SITE_NAME.tr}`,
    description: completerInstance(p.description),
    canonical: `${SITE}/tr/${p.slug}`,
    main: legalLayout(p.kicker, p.title, p.subtitle, p.body, "Son güncelleme: 20 Ağustos 2026"),
    locale: 'tr',
    links: legalLinks(which),
  });
}

const relLabelFor = (locale: Exclude<Locale, 'fr'>, key: string): string =>
  RELIABILITY_LABEL[locale]?.[key] ?? RELIABILITY[key as keyof typeof RELIABILITY].label;

const localeCauseCard = (c: Cause, locale: Exclude<Locale, 'fr'>): string => {
  const ct = causeTrans(locale, c.id)!;
  const soli = CHROME[locale].soli!;
  const relKey = bestReliability(c);
  const rel = RELIABILITY[relKey];
  const donateBtns = c.donate
    .map((d) => {
      const label = c.donate.length > 1 ? `${soli.donatePrefix}${d.org.split(' — ')[0]}` : soli.donate;
      return `<a href="${d.url}" target="_blank" rel="noopener noreferrer" class="btn-don" data-track="don" data-cause="${c.id}">${label}</a>`;
    })
    .join('');
  return `
  <div class="cause-card flex flex-col">
    <div class="flex items-start gap-3">${causeIcon(c, 'text-3xl leading-none')}<h3 class="font-display text-lg font-bold leading-tight text-ink">${ct.title}</h3></div>
    <span class="reliability mt-3 self-start" style="--rel:${rel.hex}">${relLabelFor(locale, relKey)}</span>
    <p class="mt-3 flex-1 text-sm text-ink-soft">${ct.intro}</p>
    <div class="mt-4 flex flex-wrap gap-2">${donateBtns}<button type="button" class="btn-infos" data-track="infos" data-cause="${c.id}">${soli.infos}</button></div>
  </div>`;
};

const localeCauseModal = (c: Cause, locale: Exclude<Locale, 'fr'>): string => {
  const ct = causeTrans(locale, c.id)!;
  const soli = CHROME[locale].soli!;
  const facts = c.facts
    .map((f, i) => `<li class="border-l-2 border-line-ink pl-3"><p class="text-ink">${ct.facts[i] ?? f.text}</p><a href="${f.source.url}" target="_blank" rel="noopener noreferrer" class="mt-1 inline-block text-sm text-bleu underline">${soli.source}: ${f.source.name} ↗</a></li>`)
    .join('');
  const donate = c.donate
    .map((d, i) => {
      const r = RELIABILITY[d.reliability];
      return `<div class="border border-line-ink p-3"><div class="flex items-center justify-between gap-2"><span class="font-display font-bold text-ink">${d.org}</span><span class="reliability-sm" style="--rel:${r.hex}">${relLabelFor(locale, d.reliability)}</span></div><p class="mt-1 text-sm text-ink-soft">${ct.donate[i] ?? d.note}</p><a href="${d.url}" target="_blank" rel="noopener noreferrer" class="btn-don mt-3 inline-block" data-track="don" data-cause="${c.id}">${soli.donateArrow}</a></div>`;
    })
    .join('');
  const relKey = bestReliability(c);
  const rel = RELIABILITY[relKey];
  return `
  <div id="modal-${c.id}" class="cause-modal" role="dialog" aria-modal="true" aria-label="${escapeAttr(ct.title)}" hidden>
    <div class="cause-modal-backdrop" data-close></div>
    <div class="cause-modal-box">
      <button type="button" class="cause-modal-close" data-close aria-label="Close">&times;</button>
      <div class="flex items-center gap-3 pr-6">${causeIcon(c, 'text-3xl')}<h3 class="font-display text-2xl font-black text-ink">${ct.title}</h3></div>
      <span class="reliability mt-3 inline-block" style="--rel:${rel.hex}">${relLabelFor(locale, relKey)}</span>
      <p class="mt-4 text-ink-soft">${ct.intro}</p>
      <ul class="mt-5 space-y-4">${facts}</ul>
      <div class="mt-6 border-t-2 border-ink pt-5"><p class="font-display text-lg font-bold text-ink">${soli.donateHere}</p><div class="mt-3 grid gap-3">${donate}</div><p class="mt-4 text-xs text-ink-faint">${soli.modalNote}</p></div>
    </div>
  </div>`;
};

function renderLocaleSolidarity(locale: Exclude<Locale, 'fr'>): string {
  const c = CHROME[locale];
  const soli = c.soli!;
  return `
  <section id="solidarite" class="mt-8 bg-ink text-paper" style="scroll-margin-top:4.5rem">
    <div class="tricolore h-[3px]"></div>
    <div class="mx-auto w-full max-w-6xl px-6 py-16 sm:py-20">
      <p class="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-vermillon-ink">${c.supportKicker}</p>
      <h2 class="max-w-3xl font-display text-4xl font-black leading-tight text-paper sm:text-5xl">${soli.heading}</h2>
      <p class="mt-5 max-w-2xl text-lg leading-relaxed text-paper/70">${soli.disclaimer}</p>
      <div class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">${CAUSES.map((cc) => localeCauseCard(cc, locale)).join('')}</div>
    </div>
  </section>
  ${CAUSES.map((cc) => localeCauseModal(cc, locale)).join('')}`;
}

function renderLocaleHome(locale: Exclude<Locale, 'fr'>): string {
  const c = CHROME[locale];
  const translated = TOOL_PAGES.filter((t) => toolTrans(locale, t.id));
  const n = translated.length;
  const chipColors = ['bleu', 'ink', 'vermillon', 'ink'] as const;
  const main = `
  <main class="flex-1">
    <section class="border-b border-line">
      <div class="mx-auto w-full max-w-6xl px-6 py-12 sm:py-16">
        <p class="mb-5 text-xs font-bold uppercase tracking-[0.22em] text-vermillon-ink">${c.heroKicker}</p>
        <h1 class="max-w-4xl font-display text-5xl font-black leading-[0.95] text-ink sm:text-6xl lg:text-7xl">${c.heroTitleHtml}</h1>
        <p class="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">${c.heroSub(n)}</p>
        <div class="mt-8 flex flex-wrap gap-3">${c.props.map((p, i) => chip(p, chipColors[i % 4])).join('')}</div>
        <div class="mt-8 max-w-2xl"><input id="tool-search" type="search" autocomplete="off" aria-autocomplete="list" data-liaisons="${escapeAttr(MOTS_LIAISON[locale])}" role="combobox" aria-expanded="false" aria-controls="search-results" aria-label="${escapeAttr(c.searchLabel)}" placeholder="${escapeAttr(c.searchPlaceholder(n))}" class="w-full rounded-none border-[1.5px] border-line-ink bg-paper px-4 py-3 text-base text-ink placeholder:text-ink-faint focus:border-vermillon focus:outline-none" />${searchResults(locale)}</div>
        ${searchSuggestions(locale)}
      </div>
    </section>
    ${recentSection(locale)}
    ${featuredBand(locale)}
    ${categoryGrid(locale)}
    ${(c.soli && CAUSE_I18N[locale]) ? renderLocaleSolidarity(locale) : `<section id="solidarite" class="mt-8 bg-ink text-paper" style="scroll-margin-top:4.5rem"><div class="tricolore h-[3px]"></div><div class="mx-auto w-full max-w-6xl px-6 py-16 sm:py-20"><p class="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-vermillon">${c.supportKicker}</p><h2 class="max-w-3xl font-display text-4xl font-black leading-tight text-paper sm:text-5xl">${c.supportTitle}</h2><p class="mt-5 max-w-2xl text-lg leading-relaxed text-paper/70">${c.supportSub}</p><a href="/#solidarite" class="btn-don mt-8 inline-block">${c.supportBtn}</a></div></section>`}
  </main>
  ${searchIndexScript(locale)}`;
  return shell({
    title: c.titleHome,
    description: c.descHome,
    canonical: `${SITE}/${locale}`,
    main,
    locale,
    links: homeLinks(),
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME[locale], url: `${SITE}/${locale}`, inLanguage: HTML_LANG[locale] },
      { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: translated.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: toolTrans(locale, t.id)!.h1, url: `${SITE}${toolUrlPath(t, locale)}` })) },
    ],
  });
}

/**
 * Réponse « confidentialité » alternative pour les outils à éditeur visuel (editor: true) :
 * le fichier est traité 100 % dans le navigateur et n'est jamais envoyé/stocké.
 * Remplace, à l'affichage, la réponse générique « sur nos serveurs » de CHROME[locale].faqGeneric
 * — uniquement pour ces outils, sans modifier la réponse partagée des ~100 autres outils (serveur).
 * `q` doit correspondre EXACTEMENT à la question de confidentialité de faqGeneric pour la langue.
 */
const EDITOR_PRIVACY_FAQ: Partial<Record<Exclude<Locale, 'fr'>, { q: string; a: string }>> = {
  en: { q: 'Are my files kept or shared?', a: 'No. All processing happens directly in your browser: your file is never uploaded to our servers, stored, or shared. It never leaves your device.' },
  es: { q: '¿Se guardan o comparten mis archivos?', a: 'No. Todo el procesamiento ocurre directamente en tu navegador: tu archivo nunca se sube a nuestros servidores, ni se almacena, ni se comparte. No sale de tu dispositivo.' },
  ar: { q: 'هل تُحفظ ملفاتي أو تُشارَك؟', a: 'لا. تتمّ كل المعالجة مباشرةً في متصفحك: لا يُرفَع ملفك أبدًا إلى خوادمنا، ولا يُخزَّن، ولا يُشارَك. ولا يغادر جهازك.' },
  zh: { q: '我的文件会被保存或分享吗？', a: '不会。所有处理都直接在你的浏览器中完成：你的文件绝不会被上传到我们的服务器，也不会被存储或分享。它不会离开你的设备。' },
  tr: { q: 'Dosyalarım saklanıyor veya paylaşılıyor mu?', a: 'Hayır. Tüm işlem doğrudan tarayıcınızda yapılır: dosyanız asla sunucularımıza yüklenmez, saklanmaz veya paylaşılmaz. Cihazınızdan çıkmaz.' },
};

/** Réponses génériques de la langue, avec la réponse « confidentialité » adaptée pour les outils éditeur. */
function genericFaqFor(t: ToolPage, locale: Exclude<Locale, 'fr'>): Array<{ q: string; a: string }> {
  const c = CHROME[locale];
  const override = t.editor ? EDITOR_PRIVACY_FAQ[locale] : undefined;
  if (!override) return c.faqGeneric;
  return c.faqGeneric.map((x) => (x.q === override.q ? override : x));
}

function renderLocaleToolPage(t: ToolPage, locale: Exclude<Locale, 'fr'>): string {
  const c = CHROME[locale];
  const tr = toolTrans(locale, t.id)!;
  const grp = GROUPS[t.group];
  const catLabel = CATEGORY_LABEL[t.group][locale];
  const path = toolUrlPath(t, locale)!;
  const faq = [...(tr.faq ?? []), ...genericFaqFor(t, locale)];
  const main = `
  <main class="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
    <nav class="flex items-center gap-2 text-sm text-ink-soft"><a href="/${locale}" class="hover:text-vermillon">${c.breadcrumbHome}</a><span class="text-ink-faint">/</span><a href="${categoryUrlPath(t.group, locale)}" class="hover:text-vermillon">${catLabel}</a></nav>
    <div class="mt-6 flex items-center gap-3"><span class="inline-block h-3 w-3" style="background:${grp.hex}"></span><span class="text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">${catLabel}</span></div>
    <h1 class="mt-3 font-display text-4xl font-black leading-tight text-ink sm:text-5xl">${tr.h1}</h1>
    <p class="mt-3 max-w-2xl text-lg text-ink-soft">${tr.intro}</p>
    <div id="view" data-tool="${t.id}" data-hex="${grp.hex}" data-name="${escapeAttr(tr.h1)}" class="mt-8"></div>
    <section class="mt-14 max-w-2xl border-t-2 border-ink pt-8"><h2 class="font-display text-2xl font-black text-ink">${c.faqHeading}</h2><div class="mt-5 space-y-5">${faq.map((x) => `<div><p class="font-display font-bold text-ink">${x.q}</p><p class="mt-1 text-ink-soft">${x.a}</p></div>`).join('')}</div></section>
    ${seoSections(t, locale)}
  </main>`;
  return shell({
    title: `${tr.h1} ${c.titleSuffix}`,
    description: tr.metaDescription,
    canonical: `${SITE}${path}`,
    main,
    locale,
    links: toolLinks(t),
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'WebApplication', name: tr.h1, url: `${SITE}${path}`, description: tr.metaDescription, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, isAccessibleForFree: true, keywords: keywordsFor(t, locale).join(', '), inLanguage: HTML_LANG[locale] },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) },
      // Accueil → Page catégorie localisée → Outil. Concorde avec le fil d'Ariane visible ci-dessus.
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: c.breadcrumbHome, item: `${SITE}/${locale}` }, { '@type': 'ListItem', position: 2, name: catLabel, item: `${SITE}${categoryUrlPath(t.group, locale)}` }, { '@type': 'ListItem', position: 3, name: tr.h1, item: `${SITE}${path}` }] },
    ],
  });
}

function renderSitemap(): string {
  const entries: Array<{ loc: string; alts: Array<{ hreflang: string; href: string }>; lastmod?: string }> = [];
  const homeAlts = ENABLED_LOCALES.map((l) => ({ hreflang: HREFLANG[l], href: `${SITE}${homeUrlPath(l)}` }));
  homeAlts.push({ hreflang: 'x-default', href: `${SITE}${homeUrlPath('fr')}` });
  for (const l of ENABLED_LOCALES) entries.push({ loc: `${SITE}${homeUrlPath(l)}`, alts: homeAlts });
  // Pages catégories (FR + localisées) avec leurs hreflang alternates.
  const catUrls = new Set<string>();
  for (const g of groupsWithTools('fr')) {
    const alts = categoryLinks(g).map((l) => ({ hreflang: HREFLANG[l.locale], href: `${SITE}${l.path}` }));
    const frAlt = alts.find((a) => a.hreflang === 'fr');
    if (frAlt) alts.push({ hreflang: 'x-default', href: frAlt.href });
    for (const l of categoryLinks(g)) {
      const loc = `${SITE}${l.path}`;
      catUrls.add(loc);
      entries.push({ loc, alts });
    }
  }
  const noticeAlts =[{ hreflang: 'fr', href: `${SITE}/mentions-legales` }, { hreflang: 'en', href: `${SITE}/en/legal-notice` }, { hreflang: 'es', href: `${SITE}/es/aviso-legal` }, { hreflang: 'ar', href: `${SITE}/ar/ishaar-qanuni` }, { hreflang: 'zh-Hans', href: `${SITE}/zh/falu-shengming` }, { hreflang: 'tr', href: `${SITE}/tr/yasal-bildirim` }];
  const privacyAlts = [{ hreflang: 'fr', href: `${SITE}/politique-de-confidentialite` }, { hreflang: 'en', href: `${SITE}/en/privacy-policy` }, { hreflang: 'es', href: `${SITE}/es/privacidad` }, { hreflang: 'ar', href: `${SITE}/ar/siyasat-khususiya` }, { hreflang: 'zh-Hans', href: `${SITE}/zh/yinsi-zhengce` }, { hreflang: 'tr', href: `${SITE}/tr/gizlilik-politikasi` }];
  noticeAlts.push({ hreflang: 'x-default', href: `${SITE}/mentions-legales` });
  privacyAlts.push({ hreflang: 'x-default', href: `${SITE}/politique-de-confidentialite` });
  const homeUrls = new Set(ENABLED_LOCALES.map((l) => `${SITE}${homeUrlPath(l)}`));
  const legalUrls = new Set([...noticeAlts, ...privacyAlts].map((a) => a.href));
  entries.push({ loc: `${SITE}/mentions-legales`, alts: noticeAlts });
  entries.push({ loc: `${SITE}/en/legal-notice`, alts: noticeAlts });
  entries.push({ loc: `${SITE}/es/aviso-legal`, alts: noticeAlts });
  entries.push({ loc: `${SITE}/politique-de-confidentialite`, alts: privacyAlts });
  entries.push({ loc: `${SITE}/en/privacy-policy`, alts: privacyAlts });
  entries.push({ loc: `${SITE}/es/privacidad`, alts: privacyAlts });
  entries.push({ loc: `${SITE}/ar/ishaar-qanuni`, alts: noticeAlts });
  entries.push({ loc: `${SITE}/ar/siyasat-khususiya`, alts: privacyAlts });
  entries.push({ loc: `${SITE}/zh/falu-shengming`, alts: noticeAlts });
  entries.push({ loc: `${SITE}/zh/yinsi-zhengce`, alts: privacyAlts });
  entries.push({ loc: `${SITE}/tr/yasal-bildirim`, alts: noticeAlts });
  entries.push({ loc: `${SITE}/tr/gizlilik-politikasi`, alts: privacyAlts });
  for (const t of TOOL_PAGES) {
    const alts = ENABLED_LOCALES.flatMap((l) => {
      const p = toolUrlPath(t, l);
      return p ? [{ hreflang: HREFLANG[l], href: `${SITE}${p}` }] : [];
    });
    for (const a of alts) entries.push({ loc: a.href, alts });
    const frAlt = alts.find((a) => a.hreflang === 'fr');
    if (frAlt) alts.push({ hreflang: 'x-default', href: frAlt.href });
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries
  .map((e) => `  <url><loc>${e.loc}</loc><lastmod>${e.lastmod ?? SITE_UPDATED}</lastmod><changefreq>weekly</changefreq><priority>${homeUrls.has(e.loc) ? (e.loc === `${SITE}/` ? '1.0' : '0.9') : catUrls.has(e.loc) ? '0.8' : legalUrls.has(e.loc) ? '0.3' : '0.7'}</priority>${e.alts.map((a) => `<xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`).join('')}</url>`)
  .join('\n')}
</urlset>`;
}

/** Page 404 stylée (Manifeste) — servie aux navigateurs ; l'API garde un 404 JSON.
 *  N'expose JAMAIS l'URL demandée dans le HTML (anti-XSS réfléchi). */
export function render404(locale: Locale = 'fr'): string {
  const home = localeBase(locale) || '/';
  const cc = locale === 'fr' ? null : CHROME[locale];
  const t = cc
    ? { h1: cc.e404H1, msg: cc.e404Msg, home: cc.e404Home, support: cc.e404Support, idea: cc.e404Idea, title: cc.e404Title, desc: cc.e404Msg }
    : {
        h1: 'Cette page n’existe pas (ou plus).',
        msg: 'Le lien est peut-être erroné, ou l’outil a changé d’adresse. Pas de panique : tout est gratuit, et la maison ne garde rien.',
        home: 'Retour à l’accueil', support: 'Soutenir une cause', idea: 'Une idée d’outil ? Écrivez-nous à',
        title: 'Page introuvable (404) — pour le peuple',
        desc: 'Cette page n’existe pas. Revenez à l’accueil pour retrouver les outils libres et gratuits de pourlepeuple.fr.',
      };
  const main = `
  <main class="flex-1">
    <div class="mx-auto max-w-3xl px-6 py-20 text-center sm:py-28">
      <p class="font-display text-7xl font-black leading-none text-bleu sm:text-8xl">404</p>
      <div class="tricolore mx-auto mt-5 h-[3px] w-24"></div>
      <h1 class="mt-8 font-display text-3xl font-black leading-tight text-ink sm:text-4xl">${t.h1}</h1>
      <p class="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-ink-soft">${t.msg}</p>
      <div class="mt-9 flex flex-wrap items-center justify-center gap-3">
        <a href="${home}" class="inline-block border-[1.5px] border-ink bg-ink px-6 py-3 font-display font-bold text-paper transition hover:-translate-y-0.5 hover:border-vermillon hover:bg-vermillon">${t.home}</a>
        <a href="${home}#solidarite" class="inline-block border-[1.5px] border-ink px-6 py-3 font-display font-bold text-ink transition hover:bg-ink hover:text-paper">${t.support}</a>
      </div>
      <p class="mt-10 text-sm text-ink-faint">${t.idea} ${completerInstance('{{CONTACT}}')}</p>
    </div>
  </main>`;
  return shell({ title: t.title, description: t.desc, canonical: `${SITE}${home}`, main, noindex: true, locale });
}

export default async function pageRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (_req, reply) => reply.type('text/html; charset=utf-8').send(renderHome()));

  for (const tool of TOOL_PAGES) {
    app.get(tool.path, async (_req, reply) => reply.type('text/html; charset=utf-8').send(renderToolPage(tool)));
  }

  // Pages catégories FR (`/${prefix}`). Pas de collision : les outils sont `/${prefix}/${slug}`.
  for (const g of groupsWithTools('fr')) {
    app.get(categoryUrlPath(g, 'fr'), async (_req, reply) =>
      reply.type('text/html; charset=utf-8').send(renderCategoryPage(g, 'fr')));
  }

  app.get('/mentions-legales', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderMentionsLegales()));
  app.get('/politique-de-confidentialite', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderConfidentialite()));
  app.get('/en/legal-notice', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalEn('notice')));
  app.get('/en/privacy-policy', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalEn('privacy')));
  app.get('/es/aviso-legal', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalEs('notice')));
  app.get('/es/privacidad', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalEs('privacy')));
  app.get('/ar/ishaar-qanuni', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalAr('notice')));
  app.get('/ar/siyasat-khususiya', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalAr('privacy')));
  app.get('/zh/falu-shengming', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalZh('notice')));
  app.get('/zh/yinsi-zhengce', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalZh('privacy')));
  app.get('/tr/yasal-bildirim', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalTr('notice')));
  app.get('/tr/gizlilik-politikasi', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(renderLegalTr('privacy')));

  // Pages localisées (Z5) — langues activées hors FR (slugs localisés)
  for (const loc of ENABLED_LOCALES) {
    if (loc === 'fr') continue;
    const locale = loc as Exclude<Locale, 'fr'>;
    app.get(`/${locale}`, async (_req, reply) =>
      reply.type('text/html; charset=utf-8').send(renderLocaleHome(locale)));
    // Pages catégories localisées (`/${locale}/${slug}`). Les outils sont `/${locale}/${slug}/${toolSlug}` → pas de collision.
    for (const g of groupsWithTools(locale)) {
      app.get(categoryUrlPath(g, locale), async (_req, reply) =>
        reply.type('text/html; charset=utf-8').send(renderCategoryPage(g, locale)));
    }
    for (const tool of TOOL_PAGES) {
      const p = toolUrlPath(tool, locale);
      if (p) {
        app.get(p, async (_req, reply) =>
          reply.type('text/html; charset=utf-8').send(renderLocaleToolPage(tool, locale)));
      }
    }
  }

  app.get('/sitemap.xml', async (_req, reply) => reply.type('application/xml').send(renderSitemap()));

  app.get('/robots.txt', async (_req, reply) =>
    reply.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${SITE}/sitemap.xml\n`));
}
