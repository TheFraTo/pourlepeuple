import { stat } from 'node:fs/promises';
import { run, isBinaryAvailable } from '../../utils/exec.js';
import { config } from '../../config/env.js';
import { outputPath, safeUnlink } from '../../utils/tmp.js';
import { clampInt } from '../../utils/parse.js';
import { AppError } from '../../utils/errors.js';

export interface AudioResult {
  path: string;
  ext: string;
  mime: string;
}

const FORMATS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'opus', 'm4a']);
const MIME: Record<string, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
  aac: 'audio/aac', opus: 'audio/opus', m4a: 'audio/mp4',
};

let ffmpegOk: boolean | null = null;
export async function ensureFfmpeg(): Promise<string> {
  if (ffmpegOk === null) ffmpegOk = await isBinaryAvailable(config.ffmpeg.bin);
  if (!ffmpegOk) throw new AppError('Traitement audio indisponible (ffmpeg non installé sur le serveur).', 503);
  return config.ffmpeg.bin;
}

/** Un fichier très compressé peut donner des dizaines de gigaoctets une fois en WAV. */
const MAX_SORTIE = 1024 * 1024 * 1024;

/**
 * Formats d'entrée permis. ffmpeg reconnaît un fichier à son contenu : une liste de lecture
 * (HLS, concat) lui ferait ouvrir d'autres fichiers du serveur.
 */
const FORMATS_LUS = [
  'aac', 'ac3', 'eac3', 'aiff', 'amr', 'ape', 'asf', 'au', 'avi', 'caf', 'dts', 'flac', 'flv', 'matroska',
  'mov', 'mp3', 'mpc', 'mpc8', 'mpeg', 'mpegts', 'ogg', 'tta', 'w64', 'wav', 'webm', 'wv',
].join(',');

/** Lance ffmpeg. 413 si le résultat atteint le plafond : `-fs` l'aurait tronqué en silence. */
export async function encoder(entree: string, options: string[], sortie: string, echec: string, max = MAX_SORTIE): Promise<void> {
  const ff = await ensureFfmpeg();
  try {
    await run(ff, ['-nostdin', '-format_whitelist', FORMATS_LUS, '-i', entree, '-vn', ...options, '-fs', String(max), '-y', sortie], { timeoutMs: 180_000 });
  } catch {
    await safeUnlink(sortie);
    throw new AppError(echec, 422);
  }
  // ffmpeg s'arrête dès que le morceau suivant ferait dépasser : il peut finir un peu en dessous.
  if ((await stat(sortie)).size >= max * 0.98) {
    await safeUnlink(sortie);
    throw new AppError('Résultat trop volumineux. Choisissez un format compressé (MP3, OGG), ou un fichier plus court.', 413);
  }
}

/** Convertit (ou extrait, depuis une vidéo) un flux audio vers le format choisi. */
export async function convertAudio(inputPath: string, fmt: string): Promise<AudioResult> {
  const ext = FORMATS.has(fmt) ? fmt : 'mp3';
  const out = outputPath(`audio.${ext}`);
  await encoder(inputPath, [], out, 'Conversion audio impossible (format d’entrée non géré ?).');
  return { path: out, ext, mime: MIME[ext] ?? 'application/octet-stream' };
}

/** Comprime un audio en MP3 au débit choisi. */
export async function compressAudio(inputPath: string, bitrate?: number): Promise<AudioResult> {
  const kbps = clampInt(bitrate, 96, 32, 320);
  const out = outputPath('audio-compresse.mp3');
  await encoder(inputPath, ['-b:a', `${kbps}k`], out, 'Compression audio impossible (format d’entrée non géré ?).');
  return { path: out, ext: 'mp3', mime: 'audio/mpeg' };
}

/** Extrait la piste audio d'une vidéo (équivalent à une conversion sans vidéo). */
export const extractAudio = (inputPath: string, fmt: string): Promise<AudioResult> => convertAudio(inputPath, fmt);
