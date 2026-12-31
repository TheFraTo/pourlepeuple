import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { AppError } from './errors.js';
import { recordSecurity } from '../services/metrics/metrics.service.js';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

/** Une IP n'est « publique » que si sa portée est unicast global (rejette privé/loopback/etc.). */
function ipIsPublic(ip: string): boolean {
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    addr = ipaddr.parse(ip);
  } catch {
    return false;
  }
  if (addr.kind() === 'ipv6') {
    const v6 = addr as ipaddr.IPv6;
    // « ::a.b.c.d », forme abandonnée d'une adresse IPv4, est classée publique par `ipaddr`.
    if (v6.parts.slice(0, 6).every((p) => p === 0)) return false;
    if (v6.isIPv4MappedAddress()) addr = v6.toIPv4Address();
  }
  return addr.range() === 'unicast';
}

/** Retire les crochets d'une IPv6 lue dans une URL : ni `ipaddr` ni le DNS ne les acceptent. */
function sansCrochets(hote: string): string {
  return hote.startsWith('[') && hote.endsWith(']') ? hote.slice(1, -1) : hote;
}

/** Ports du web. Les autres mènent à des services qui n'ont rien d'une page. */
export const PORTS_AUTORISES = new Set([80, 443]);

export interface AdresseVerifiee {
  address: string;
  family: number;
}

async function adresses(hote: string): Promise<AdresseVerifiee[]> {
  const h = sansCrochets(hote);
  if (ipaddr.isValid(h)) return [{ address: h, family: ipaddr.parse(h).kind() === 'ipv6' ? 6 : 4 }];
  return h ? lookup(h, { all: true }) : [];
}

/**
 * Résout un hôte et rend l'adresse à joindre, ou `null` si une seule de ses adresses est interne.
 *
 * L'appelant doit se connecter à CETTE adresse et non au nom : une seconde résolution pourrait
 * répondre autre chose. Dans le doute (DNS en échec, aucune adresse), on refuse.
 */
export async function resoudrePublic(hote: string): Promise<AdresseVerifiee | null> {
  const liste = await adresses(hote).catch(() => []);
  if (liste.length === 0 || !liste.every((a) => ipIsPublic(a.address))) return null;
  return liste.find((a) => a.family === 4) ?? liste[0]!;
}

/**
 * Contrôle l'adresse saisie par un visiteur, pour lui expliquer un refus.
 *
 * La protection elle-même est dans `proxy-filtrant.ts`, qui revérifie chaque connexion.
 */
export async function assertPublicUrl(raw: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new AppError('URL invalide.', 400);
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new AppError('Seules les URL http(s) sont autorisées.', 400);
  }
  if (url.port && !PORTS_AUTORISES.has(Number(url.port))) {
    throw new AppError('Seuls les ports 80 et 443 sont autorisés.', 400);
  }

  const liste = await adresses(url.hostname).catch(() => []);
  if (liste.length === 0) throw new AppError('Hôte introuvable (DNS).', 400);
  if (!liste.every((a) => ipIsPublic(a.address))) {
    recordSecurity('ssrf');
    throw new AppError('URL refusée : adresse interne/privée bloquée (anti-SSRF).', 400);
  }
  return url.toString();
}
