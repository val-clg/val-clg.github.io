// Compression des vidéos avant l'envoi, directement sur l'appareil (rien ne part ailleurs).
// Garde la vidéo d'origine quand elle est déjà lisible partout (H.264, 1080p au plus, moins de 45 Mo).
// Sinon, la ramène en 1080p avec un débit élevé, en restant sous la limite de 50 Mo de Supabase (formule gratuite).
import { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } from "https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/+esm";

export const LIMIT = 45 * 1024 * 1024;   // marge sous les 50 Mo
export const MAX_SECONDS = 7 * 60;       // 7 minutes maximum
const AUDIO_BPS = 160_000;
const MAX_SIDE = 1080;                   // petit côté maximum (1080p)
const MAX_BPS = 5_000_000, MIN_BPS = 1_200_000;  // 5 Mbit/s : net pour des images de jeu qui bougent vite

export const canCompress = () => typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined";

export async function duration(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try { return await input.computeDuration(); } finally { input.dispose?.(); }
}

// la vidéo peut-elle partir telle quelle ? (format lu par tous les navigateurs, taille raisonnable)
export async function keepOriginal(file) {
  if (file.size > LIMIT) return false;
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const t = await input.getPrimaryVideoTrack(); if (!t) return false;
    const codec = await t.codec, side = Math.min(t.displayWidth, t.displayHeight);
    return codec === "avc" && side <= MAX_SIDE;
  } catch (e) { return false; } finally { input.dispose?.(); }
}

// onProgress(0..1). Renvoie un File MP4 (H.264 + AAC) prêt à envoyer.
// opts.trim = { start, end } (en secondes) pour ne garder qu'un passage (montage).
export async function compress(file, onProgress = () => {}, opts = {}) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const full = await input.computeDuration(), secs = opts.trim ? Math.max(0, Math.min(full, opts.trim.end) - opts.trim.start) : full;
  if (secs > MAX_SECONDS) throw new Error("too_long");
  // le plus haut débit possible sans dépasser la limite de taille (les clips longs descendent, les courts restent à 5 Mbit/s)
  const videoBps = Math.max(MIN_BPS, Math.min(MAX_BPS, Math.floor((LIMIT * 8) / Math.max(secs, 1) - AUDIO_BPS)));
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const conversion = await Conversion.init({
    input, output, ...(opts.trim ? { trim: { start: opts.trim.start, end: Math.min(full, opts.trim.end) } } : {}),
    video: track => {
      const w = track.displayWidth, h = track.displayHeight, side = Math.min(w, h);
      const size = side > MAX_SIDE ? (w >= h ? { height: MAX_SIDE } : { width: MAX_SIDE }) : {};
      return { ...size, codec: "avc", bitrate: videoBps, frameRate: 30, forceTranscode: true };  // 30 i/s : deux fois moins d'images à encoder pour les vidéos en 60
    },
    audio: { codec: "aac", bitrate: AUDIO_BPS, numberOfChannels: 2, sampleRate: 48000 },
  });
  if (!conversion.isValid) throw new Error("unsupported: " + JSON.stringify(conversion.discardedTracks.map(t => t.reason)));
  conversion.onProgress = p => onProgress(p);
  await conversion.execute();
  const out = new File([target.buffer], file.name.replace(/\.[^.]+$/, "") + ".mp4", { type: "video/mp4" });
  return { file: out, seconds: secs, droppedAudio: conversion.discardedTracks.some(t => t.track.type === "audio") };
}
