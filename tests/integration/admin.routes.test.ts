import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { hashPassword } from '../../src/utils/password.js';
import { generateTotpSecret, totpGenerate } from '../../src/utils/totp.js';

// On configure l'admin AVANT de charger l'app (config lue à l'import).
const USER = 'admin';
const PW = 'MotDePasseTest!2026';
let app: FastifyInstance;
let secret: string;
const SESSION_COOKIE = 'pp_admin';

function form(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
}
function postLogin(payload: string) {
  return app.inject({
    method: 'POST',
    url: '/admin/login',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload,
  });
}

beforeAll(async () => {
  secret = generateTotpSecret();
  process.env.ADMIN_USER = USER;
  process.env.ADMIN_PASSWORD_HASH = await hashPassword(PW);
  process.env.ADMIN_TOTP_SECRET = secret;
  process.env.SESSION_SECRET = 'secret-de-session-pour-les-tests-0123456789abcdef';
  process.env.ADMIN_ALLOWED_COUNTRIES = 'FR';
  const { buildApp } = await import('../../src/app.js');
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

describe('admin /admin (auth X3)', () => {
  it('GET /admin/login → page de login', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin/login' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('Administration');
    expect(res.headers['x-robots-tag']).toContain('noindex');
  });

  it('GET /admin sans session → redirige vers /admin/login', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin' });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/admin/login');
  });

  it('GET /admin/api/snapshot sans session → 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin/api/snapshot' });
    expect(res.statusCode).toBe(401);
  });

  it('login mauvais mot de passe → 401', async () => {
    const res = await postLogin(form({ user: USER, password: 'faux', token: totpGenerate(secret) }));
    expect(res.statusCode).toBe(401);
  });

  it('login mauvais code 2FA → 401', async () => {
    const res = await postLogin(form({ user: USER, password: PW, token: '000000' }));
    expect(res.statusCode).toBe(401);
  });

  it('login correct → 302 + cookie de session, puis dashboard accessible', async () => {
    const res = await postLogin(form({ user: USER, password: PW, token: totpGenerate(secret) }));
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/admin');
    const cookie = res.cookies.find((c) => c.name === SESSION_COOKIE);
    expect(cookie).toBeTruthy();
    const cookieHeader = `${SESSION_COOKIE}=${cookie!.value}`;

    const dash = await app.inject({ method: 'GET', url: '/admin', headers: { cookie: cookieHeader } });
    expect(dash.statusCode).toBe(200);
    expect(dash.body).toContain('Tableau de bord');

    const snap = await app.inject({ method: 'GET', url: '/admin/api/snapshot', headers: { cookie: cookieHeader } });
    expect(snap.statusCode).toBe(200);
    expect(snap.json()).toHaveProperty('totals');
    expect(snap.json()).toHaveProperty('queue');
  });

  it('anti-brute-force : verrouillage après 5 échecs (429)', async () => {
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await postLogin(form({ user: USER, password: 'faux', token: '000000' }));
    }
    const res = await postLogin(form({ user: USER, password: PW, token: totpGenerate(secret) }));
    expect(res.statusCode).toBe(429);
  });
});
