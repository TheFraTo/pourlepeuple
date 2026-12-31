import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('les programmes lancés sur des fichiers reçus n’héritent pas des secrets de l’administration', async () => {
  const secrets = { ADMIN_PASSWORD_HASH: 'empreinte', ADMIN_TOTP_SECRET: 'JBSWY3DPEHPK3PXP', SESSION_SECRET: 'session' };
  Object.assign(process.env, secrets);
  const { config } = await import('../../src/config/env.js');
  expect(config.admin.passwordHash).toBe('empreinte');

  const vu = execFileSync(process.execPath, ['-e', 'console.log(Object.keys(process.env).join())'], { encoding: 'utf8' }).trim().split(',');
  expect(vu.filter((nom) => nom in secrets)).toEqual([]);
});
