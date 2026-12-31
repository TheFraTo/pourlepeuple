/**
 * Enrôlement de l'admin du dashboard. À lancer en LOCAL ou sur le serveur :
 *   npm run admin:set
 *
 * Demande identifiant + mot de passe (saisie masquée), puis génère :
 *   - le hash scrypt du mot de passe (le mot de passe en clair ne transite JAMAIS par le web)
 *   - un secret TOTP (2FA) + son QR à scanner dans Google Authenticator / Aegis / FreeOTP
 *   - un SESSION_SECRET aléatoire
 * et imprime les lignes `.env` à copier. N'écrit rien automatiquement.
 */
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import QRCode from 'qrcode';
import { hashPassword } from '../src/utils/password.js';
import { generateTotpSecret, totpKeyuri } from '../src/utils/totp.js';

const ISSUER = 'pourlepeuple.fr';

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const onData = (chunk: string): void => {
      process.stdin.pause();
      process.stdin.off('data', onData);
      resolve(chunk.replace(/[\r\n]+$/, ''));
    };
    process.stdin.on('data', onData);
  });
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    stdin.resume();
    if (stdin.setRawMode) stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    let input = '';
    const onData = (ch: string): void => {
      for (const c of ch) {
        const code = c.charCodeAt(0);
        if (c === '\r' || c === '\n' || code === 4) {
          // Entrée / Ctrl+D → valide
          if (stdin.setRawMode) stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(input);
          return;
        }
        if (code === 3) {
          // Ctrl+C → abandon
          stdout.write('\n');
          process.exit(1);
        } else if (code === 127 || code === 8) {
          // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            stdout.write('\b \b');
          }
        } else if (code >= 32) {
          input += c;
          stdout.write('*');
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  process.stdout.write('\n=== Enrolement admin — pourlepeuple.fr ===\n\n');
  const user = (await prompt('Identifiant admin : ')).trim();
  if (!user) {
    process.stderr.write('Identifiant vide. Abandon.\n');
    process.exit(1);
  }
  const pw = await promptHidden('Mot de passe       : ');
  const pw2 = await promptHidden('Confirmer          : ');
  if (pw.length < 10) {
    process.stderr.write('\nMot de passe trop court (10 caracteres minimum). Abandon.\n');
    process.exit(1);
  }
  if (pw !== pw2) {
    process.stderr.write('\nLes mots de passe different. Abandon.\n');
    process.exit(1);
  }

  const passwordHash = await hashPassword(pw);
  const totpSecret = generateTotpSecret();
  const sessionSecret = randomBytes(32).toString('hex');
  const uri = totpKeyuri(user, ISSUER, totpSecret);
  const qr = await QRCode.toString(uri, { type: 'utf8', small: true });

  process.stdout.write('\n2FA — scanne ce QR dans ton app d’authentification :\n\n');
  process.stdout.write(qr + '\n');
  process.stdout.write(`(ou saisie manuelle de la cle : ${totpSecret})\n`);

  process.stdout.write('\n--- A copier dans ton fichier .env ---\n\n');
  process.stdout.write(`ADMIN_USER=${user}\n`);
  process.stdout.write(`ADMIN_PASSWORD_HASH=${passwordHash}\n`);
  process.stdout.write(`ADMIN_TOTP_SECRET=${totpSecret}\n`);
  process.stdout.write(`SESSION_SECRET=${sessionSecret}\n`);
  process.stdout.write('ADMIN_ALLOWED_COUNTRIES=FR\n');
  process.stdout.write('\nPuis redemarre l’app (pm2 restart pourlepeuple). Le QR ne sera plus affiche ensuite.\n\n');
  process.exit(0);
}

void main();
