import { config } from './env.js';

/**
 * Ce qui change d'une instance à l'autre : qui publie le site, comment le joindre, qui l'héberge.
 * Les pages légales portent des jetons `{{…}}` à la place de ces valeurs, dans les six langues.
 *
 * Une valeur absente s'affiche « [À compléter : NOM_DE_LA_VARIABLE] » : une mention légale
 * manquante doit se voir, pas passer inaperçue.
 */
const { publisher, contactEmail, hosting, sourceUrl } = config.instance;

const echapper = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const aCompleter = (variable: string): string => `[À compléter : ${variable}]`;

/** Lien vers le code source : la licence AGPL demande de le proposer aux visiteurs. */
export const SOURCE_URL = echapper(sourceUrl);

const VALEURS: Record<string, string> = {
  PUBLISHER: publisher ? echapper(publisher) : aCompleter('SITE_PUBLISHER'),
  CONTACT: contactEmail
    ? `<a href="mailto:${echapper(contactEmail)}">${echapper(contactEmail)}</a>`
    : aCompleter('SITE_CONTACT_EMAIL'),
  HOSTING: hosting
    ? `<p>${hosting.split('|').map((ligne) => echapper(ligne.trim())).join('<br />')}</p>`
    : `<p>${aCompleter('SITE_HOSTING')}</p>`,
  SOURCE: `<a href="${SOURCE_URL}" target="_blank" rel="noopener noreferrer">${SOURCE_URL}</a>`,
};

/** Remplace les jetons `{{PUBLISHER}}`, `{{CONTACT}}`, `{{HOSTING}}` et `{{SOURCE}}`. */
export const completerInstance = (html: string): string =>
  html.replace(/\{\{(PUBLISHER|CONTACT|HOSTING|SOURCE)\}\}/g, (_m, nom: string) => VALEURS[nom]!);
