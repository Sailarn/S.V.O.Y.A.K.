import type { MediaKind } from '@svoyak/siq';

// The extension a downloaded link's file is stored under in the pack.

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'text/html': '.html',
};

const FALLBACK_EXTENSION: Record<MediaKind, string> = {
  image: '.jpg',
  audio: '.mp3',
  video: '.mp4',
  html: '.html',
};

export function extensionFor(kind: MediaKind, url: string, contentType: string | null): string {
  const declared = EXTENSIONS[(contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? ''];
  if (declared) return declared;

  const fromUrl = new URL(url).pathname.match(/\.[a-z0-9]{1,5}$/i)?.[0];
  return fromUrl ?? FALLBACK_EXTENSION[kind];
}
