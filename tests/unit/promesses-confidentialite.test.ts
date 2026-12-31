import { uploadPath } from '../../src/utils/tmp.js';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOOL_PAGES } from '../../src/config/tools.js';
import { toolTrans, type Locale } from '../../src/config/i18n.js';

/**
 * « Votre fichier n'est jamais envoyé » n'est vrai que pour les outils qui travaillent dans le
 * navigateur. Une page d'outil serveur ne doit le promettre dans aucune langue.
 */
const js = readFileSync('public/app.js', 'utf8');
const editeurs = new Set([.../const EDITOR_TOOLS = \{([^}]*)\}/.exec(js)![1]!.matchAll(/'([a-z0-9-]+)':/g)].map((m) => m[1]));
/** Outils du catalogue qui envoient le fichier à notre serveur. */
const serveur = TOOL_PAGES.filter((t) => new RegExp(`id: '${t.id}', endpoint: '/api/`).test(js) && !editeurs.has(t.id));
// « Fusionner » travaille dans le navigateur, et n'envoie qu'en secours : sa page le dit.
const MIXTES = new Set(['pdf-merge']);

const PROMESSES = new RegExp([
  '100 ?% ?local', '%100 yerel', '100% 本地', 'local(ement|ly)', '(fully|totalmente|forma) local', 'procesamiento[^.]*local',
  'n’est (jamais )?envoyé', 'ne quitt', 'never (leave|uploaded)', 'nunca sale', 'no se sube', 'your browser', 'votre navigateur', 'tu navegador',
  'محلي', 'لا تغادر', 'فلا تُرفع', '本地', '绝不(上传|外传)', '您的浏览器', 'yerel (olarak|yapılır|işleme)', 'tarayıcınızda', 'asla (yüklenmez|ortama)',
].join('|'), 'i');

describe('promesses de confidentialité', () => {
  it('repère les outils qui passent par le serveur', () => {
    expect(serveur.length).toBeGreaterThan(80);
  });

  it.each(['fr', 'en', 'es', 'ar', 'zh', 'tr'] as const)('aucun outil serveur ne se dit local (%s)', (langue) => {
    const fautes: string[] = [];
    for (const page of serveur) {
      if (MIXTES.has(page.id)) continue;
      const t = langue === 'fr' ? page : toolTrans(langue as Exclude<Locale, 'fr'>, page.id);
      const trouve = PROMESSES.exec(JSON.stringify(t));
      if (trouve) fautes.push(`${page.id} : « ${trouve[0]} »`);
    }
    expect(fautes).toEqual([]);
  });
});

describe('noms de fichiers', () => {
  it('le chemin d’un fichier reçu ne garde que l’extension', () => {
    expect(uploadPath('Bulletin_Jeanne_Martin.PDF')).toMatch(/[\\/][0-9a-f-]{36}\.pdf$/);
    expect(uploadPath('Jeanne Martin')).toMatch(/[\\/][0-9a-f-]{36}$/);
    expect(uploadPath('../a.p/df')).toMatch(/[\\/][0-9a-f-]{36}$/);
  });
});
