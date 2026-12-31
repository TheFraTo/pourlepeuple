import path from 'node:path';
import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';
import { ghostscriptParDefaut, libreofficeParDefaut } from './programmes.js';

dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(3000),

  TMP_DIR: z.string().default('./tmp'),
  UPLOAD_DIR: z.string().default('./tmp/uploads'),
  OUTPUT_DIR: z.string().default('./tmp/output'),

  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(100),
  MAX_FILES_PER_REQUEST: z.coerce.number().int().positive().default(20),

  FILE_RETENTION_MINUTES: z.coerce.number().positive().default(20),
  CLEANUP_CRON: z.string().default('*/10 * * * *'),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),

  // File d'attente des traitements lourds (Ghostscript, LibreOffice, Chromium, Tesseract…)
  HEAVY_CONCURRENCY: z.coerce.number().int().positive().default(2),
  HEAVY_QUEUE_MAX: z.coerce.number().int().positive().default(50),
  HEAVY_WAIT_MS: z.coerce.number().int().positive().default(45000),
  // Détourage ML (worker isolé, 1,2 à 2,5 Go par image) : file dédiée, 1 seul à la fois par défaut.
  HEAVY_ML_CONCURRENCY: z.coerce.number().int().positive().default(1),

  GHOSTSCRIPT_BIN: z.string().default(ghostscriptParDefaut),
  QPDF_BIN: z.string().default('qpdf'),
  LIBREOFFICE_BIN: z.string().default(libreofficeParDefaut),
  TESSERACT_BIN: z.string().default('tesseract'),
  DCRAW_BIN: z.string().default('dcraw'),
  PANDOC_BIN: z.string().default('pandoc'),
  FFMPEG_BIN: z.string().default('ffmpeg'),

  // Par défaut (non défini), le CORS retombe sur l'origine du site (cf. SITE_HOST)
  // plutôt que le wildcard « * ». Surchargeable via la variable d'environnement.
  CORS_ORIGIN: z.string().default(''),

  // --- Dashboard admin ---
  ADMIN_USER: z.string().default(''),
  ADMIN_PASSWORD_HASH: z.string().default(''), // scrypt « saltHex:hashHex » (jamais le mot de passe en clair)
  ADMIN_TOTP_SECRET: z.string().default(''), // base32, pour la 2FA TOTP
  ADMIN_ALLOWED_COUNTRIES: z.string().default('FR'), // géo-filtrage (défense en profondeur)
  ADMIN_SESSION_TTL_MIN: z.coerce.number().int().positive().default(60),
  ADMIN_LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  ADMIN_LOGIN_LOCK_MIN: z.coerce.number().int().positive().default(15),
  SESSION_SECRET: z.string().default(''), // signe les cookies de session (>=32 car. recommandé)

  // --- Métriques ---
  METRICS_FILE: z.string().default('./data/metrics.json'), // hors tmp/ (non purgé)
  // Fichier des signalements. Configurable pour la meme raison que METRICS_FILE :
  // sans cela, la suite de tests ecrit dans les vraies donnees du poste de dev.
  REPORTS_FILE: z.string().default('./data/reports.jsonl'),
  METRICS_FLUSH_SECONDS: z.coerce.number().int().positive().default(30),
  // IP(s) à EXCLURE de toutes les statistiques (opérateur). Liste séparée par des virgules.
  EXCLUDED_IPS: z.string().default(''),
  // Hôte du site (sans schéma) : sert à classer le référent « internal » dans les sources de trafic.
  SITE_HOST: z.string().default('pourlepeuple.fr'),

  // --- Identité de l'instance, affichée dans les pages légales ---
  SITE_PUBLISHER: z.string().default(''),
  SITE_CONTACT_EMAIL: z.string().default(''),
  SITE_HOSTING: z.string().default(''), // nom, adresse, téléphone : lignes séparées par « | »
  SITE_SOURCE_URL: z.string().url().default('https://github.com/TheFraTo/pourlepeuple'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error(
    "❌ Variables d'environnement invalides:\n",
    JSON.stringify(parsed.error.flatten().fieldErrors, null, 2),
  );
  process.exit(1);
}

const raw = parsed.data;

// Les programmes externes héritent de `process.env` et ouvrent des fichiers reçus : pas de secret ici.
for (const secret of ['ADMIN_PASSWORD_HASH', 'ADMIN_TOTP_SECRET', 'SESSION_SECRET']) delete process.env[secret];
const root = process.cwd();
const resolve = (p: string): string => (path.isAbsolute(p) ? p : path.resolve(root, p));

export const config = {
  env: raw.NODE_ENV,
  instance: {
    publisher: raw.SITE_PUBLISHER.trim(),
    contactEmail: raw.SITE_CONTACT_EMAIL.trim(),
    hosting: raw.SITE_HOSTING.trim(),
    sourceUrl: raw.SITE_SOURCE_URL,
  },
  isProd: raw.NODE_ENV === 'production',
  host: raw.HOST,
  port: raw.PORT,
  dirs: {
    tmp: resolve(raw.TMP_DIR),
    upload: resolve(raw.UPLOAD_DIR),
    output: resolve(raw.OUTPUT_DIR),
  },
  limits: {
    maxFileSizeBytes: Math.round(raw.MAX_FILE_SIZE_MB * 1024 * 1024),
    maxFileSizeMb: raw.MAX_FILE_SIZE_MB,
    maxFiles: raw.MAX_FILES_PER_REQUEST,
  },
  cleanup: {
    retentionMs: raw.FILE_RETENTION_MINUTES * 60 * 1000,
    retentionMinutes: raw.FILE_RETENTION_MINUTES,
    cron: raw.CLEANUP_CRON,
  },
  rateLimit: {
    max: raw.RATE_LIMIT_MAX,
    window: raw.RATE_LIMIT_WINDOW,
  },
  heavy: {
    concurrency: raw.HEAVY_CONCURRENCY,
    mlConcurrency: raw.HEAVY_ML_CONCURRENCY,
    queueMax: raw.HEAVY_QUEUE_MAX,
    waitMs: raw.HEAVY_WAIT_MS,
  },
  ghostscript: {
    bin: raw.GHOSTSCRIPT_BIN,
  },
  qpdf: {
    bin: raw.QPDF_BIN,
  },
  libreoffice: {
    bin: raw.LIBREOFFICE_BIN,
  },
  tesseract: {
    bin: raw.TESSERACT_BIN,
  },
  dcraw: {
    bin: raw.DCRAW_BIN,
  },
  pandoc: {
    bin: raw.PANDOC_BIN,
  },
  ffmpeg: {
    bin: raw.FFMPEG_BIN,
  },
  cors: {
    // Non défini → origine du site (https://<SITE_HOST>), pas de wildcard.
    // « * » explicite reste possible ; sinon liste d'origines séparées par virgules.
    origin: ((): true | string[] => {
      const v = raw.CORS_ORIGIN.trim();
      if (v === '*') return true;
      if (v === '') return [`https://${raw.SITE_HOST.trim().toLowerCase()}`];
      return v.split(',').map((s) => s.trim()).filter(Boolean);
    })(),
  },
  admin: {
    user: raw.ADMIN_USER,
    passwordHash: raw.ADMIN_PASSWORD_HASH,
    totpSecret: raw.ADMIN_TOTP_SECRET,
    // Le dashboard n'est actif que si les 3 secrets sont fournis (sinon /admin → 503 explicite).
    configured: Boolean(raw.ADMIN_USER && raw.ADMIN_PASSWORD_HASH && raw.ADMIN_TOTP_SECRET),
    allowedCountries: raw.ADMIN_ALLOWED_COUNTRIES.split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
    sessionTtlMs: raw.ADMIN_SESSION_TTL_MIN * 60 * 1000,
    maxAttempts: raw.ADMIN_LOGIN_MAX_ATTEMPTS,
    lockMs: raw.ADMIN_LOGIN_LOCK_MIN * 60 * 1000,
    // À défaut de SESSION_SECRET, un secret éphémère (les sessions ne survivent pas au redémarrage).
    sessionSecret: raw.SESSION_SECRET || randomBytes(32).toString('hex'),
  },
  metrics: {
    file: resolve(raw.METRICS_FILE),
    reportsFile: resolve(raw.REPORTS_FILE),
    flushMs: raw.METRICS_FLUSH_SECONDS * 1000,
    // Set d'IP exclues de TOUS les compteurs (opérateur derrière son propre poste).
    excludedIps: new Set(
      raw.EXCLUDED_IPS.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
    // Hôte propre (minuscule) pour la classification « internal » des sources de trafic.
    siteHost: raw.SITE_HOST.trim().toLowerCase(),
  },
} as const;

export type AppConfig = typeof config;
