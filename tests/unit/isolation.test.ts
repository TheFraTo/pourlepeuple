import { describe, it, expect } from 'vitest';
import {
  isolerCompletement,
  isolerReseau,
  isolerBureautique,
  bubblewrapDisponible,
  unshareDisponible,
  repertoiresDeTravail,
  etatIsolation,
} from '../../src/utils/isolation.js';

/**
 * pandoc et LibreOffice vont réellement chercher les ressources citées dans les documents
 * qu'on leur confie : image distante téléchargée, fichier local lu. Vérifié
 * avec un serveur d'écoute — les deux émettent la requête.
 *
 * Ces tests ne peuvent pas vérifier l'isolation elle-même : elle dépend du noyau Linux, et
 * la suite tourne aussi sous Windows où bubblewrap n'existe pas. Ils verrouillent donc ce
 * qui est vérifiable partout : la FORME de la commande produite, et surtout le fait qu'un
 * repli silencieux reste détectable — un appelant qui croirait à tort être isolé rouvrirait
 * la faille sans que rien ne le signale.
 */

describe('isolation des convertisseurs externes', () => {
  it('enveloppe la commande quand bubblewrap est présent, la laisse intacte sinon', async () => {
    const dispo = await bubblewrapDisponible();
    const cmd = await isolerCompletement(
      { bin: 'pandoc', args: ['/entree.md', '-o', '/sortie.docx'] },
      ['/travail'],
    );

    if (dispo) {
      expect(cmd.bin).toBe('bwrap');
      // Le réseau et la vue du système de fichiers doivent être retirés, sinon
      // l'enveloppe ne protège de rien.
      expect(cmd.args).toContain('--unshare-all');
      expect(cmd.args).toContain('--die-with-parent');
      // Le répertoire de travail doit rester accessible en écriture, sinon pandoc
      // ne peut pas déposer son résultat.
      expect(cmd.args.join(' ')).toContain('--bind /travail /travail');
      // Répertoire courant explicite : sans lui, pandoc résout les chemins relatifs depuis
      // un emplacement implicite qui peut ne pas exister dans la vue réduite.
      expect(cmd.args).toContain('--chdir');
      // La commande d'origine est conservée telle quelle, à la fin.
      expect(cmd.args.slice(-3)).toEqual(['/entree.md', '-o', '/sortie.docx']);
      expect(cmd.args).toContain('pandoc');
    } else {
      expect(cmd).toEqual({ bin: 'pandoc', args: ['/entree.md', '-o', '/sortie.docx'] });
    }
  });

  it('sonde l’isolation avec les montages définitifs, jamais avec un environnement plus pauvre', async () => {
    // Régression : la première version lançait `/bin/true` sans monter `/bin`. La sonde
    // échouait donc toujours (« execvp /bin/true: No such file or directory »), le site
    // retombait sur `--sandbox` et trois outils Markdown restaient morts,
    // sans le moindre signal. Une sonde qui ne s'exécute pas dans le même environnement
    // que la commande réelle ne prouve rien.
    const reel = await isolerCompletement({ bin: 'pandoc', args: ['x.md'] }, repertoiresDeTravail());
    if (reel.bin !== 'bwrap') return; // hors Linux, rien à vérifier

    const montages = reel.args.slice(0, reel.args.indexOf('pandoc'));
    // Les répertoires de travail doivent être montés — c'est ce qui manquait à la sonde.
    for (const d of repertoiresDeTravail()) expect(montages).toContain(d);
    // Le binaire sondé doit vivre sous /usr, seul chemin monté inconditionnellement.
    expect(montages).toContain('/usr');
  });

  it('annonce clairement un repli, au lieu de le laisser silencieux', async () => {
    // Sans ce message, pandoc repasserait sous `--sandbox` et rendrait des 500 opaques sur
    // docx, odt et epub sans que personne ne sache pourquoi.
    const etat = await etatIsolation();
    expect(etat.message).toBeTruthy();
    if (etat.bwrap && etat.bureautique) {
      expect(etat.message).toContain('active');
    } else {
      expect(etat.message).toContain('Isolation incomplète');
      if (!etat.bwrap) expect(etat.message).toContain('sandbox');
      if (!etat.bureautique) expect(etat.message).toContain('image');
    }
  });

  it('retire le réseau à LibreOffice quand unshare est présent', async () => {
    const dispo = await unshareDisponible();
    const cmd = await isolerReseau({ bin: 'soffice', args: ['--headless', '--convert-to', 'pdf'] });

    if (dispo) {
      expect(cmd.bin).toBe('unshare');
      expect(cmd.args.slice(0, 3)).toEqual(['--net', '--map-root-user', 'soffice']);
      expect(cmd.args.slice(-3)).toEqual(['--headless', '--convert-to', 'pdf']);
    } else {
      expect(cmd).toEqual({ bin: 'soffice', args: ['--headless', '--convert-to', 'pdf'] });
    }
  });

  it('n’expose à LibreOffice que son dossier de travail', async () => {
    const dossier = repertoiresDeTravail()[1]!;
    const cmd = await isolerBureautique({ bin: 'soffice', args: ['--headless'] }, dossier);
    if (cmd.bin !== 'bwrap') return; // hors Linux, ou LibreOffice absent
    const masques = cmd.args.filter((_, i) => cmd.args[i - 1] === '--tmpfs');
    expect(masques).toEqual(expect.arrayContaining(['/tmp', '/home', '/var', process.cwd()]));
    // Seul montage en écriture, et après les dossiers masqués : sinon il disparaîtrait.
    expect(cmd.args.filter((a) => a === '--bind')).toHaveLength(1);
    expect(cmd.args.indexOf('--bind')).toBeGreaterThan(cmd.args.lastIndexOf('--tmpfs'));
    expect(cmd.args).toContain('--unshare-all');
  });

  it('expose les deux répertoires de travail, sans quoi la conversion échouerait', async () => {
    // L'entrée et la sortie ne vivent pas au même endroit : oublier l'un des deux donne
    // soit « fichier introuvable », soit « permission refusée » à l'écriture.
    const dirs = repertoiresDeTravail();
    expect(dirs).toHaveLength(2);
    expect(new Set(dirs).size).toBe(2);
    for (const d of dirs) expect(d).toBeTruthy();
  });

  it('mémorise la détection au lieu de relancer un processus à chaque conversion', async () => {
    // La détection lance un vrai binaire : la refaire à chaque appel ajouterait des
    // dizaines de millisecondes à toutes les conversions du site.
    //
    // La borne est large à dessein. Ce test ne mesure pas une performance — il vérifie
    // qu'aucun processus n'est lancé : soixante lancements coûteraient plusieurs secondes,
    // même sur une machine au repos. Une borne serrée ne prouverait rien de plus et
    // clignoterait dès que la machine est occupée ailleurs, ce qui est arrivé.
    const debut = Date.now();
    for (let i = 0; i < 30; i += 1) {
      await bubblewrapDisponible();
      await unshareDisponible();
    }
    expect(Date.now() - debut).toBeLessThan(2000);
  });
});
