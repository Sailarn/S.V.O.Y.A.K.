import type { ServerResponse } from 'node:http';
import { CONTENT_ENTRY, type Pack, parsePackage } from '@svoyak/siq';
import yauzl, { type Entry } from 'yauzl-promise';
import { packPath } from '../storage/paths.ts';

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  opus: 'audio/ogg',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  html: 'text/html; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
};

/** For bytes that came from a pack or a link — a stranger's: never a page of the game's own.
 *  Opened directly, an `.html` or `.svg` from a pack would otherwise run its script as the
 *  game, with the host keys in reach; `sandbox` gives it an origin of its own and no script,
 *  and `nosniff` keeps a browser from guessing a page out of anything else. As a picture, a
 *  sound or a clip in the game's own page, it plays as before. */
export const STRANGERS_BYTES_HEADERS: Readonly<Record<string, string>> = {
  'content-security-policy':
    "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'",
  'x-content-type-options': 'nosniff',
};

export function contentTypeFor(entry: string): string {
  const extension = entry.slice(entry.lastIndexOf('.') + 1).toLowerCase();
  return CONTENT_TYPES[extension] ?? 'application/octet-stream';
}

export class PackNotFound extends Error {}

async function findEntry(path: string, wanted: string) {
  const zip = await yauzl.open(path);
  const target = decodeURIComponent(wanted).normalize('NFC').toLowerCase();

  for await (const entry of zip) {
    let name = entry.filename;
    try {
      name = decodeURIComponent(name);
    } catch {
      // A stray percent that is not an escape: compare the raw name.
    }
    if (name.normalize('NFC').toLowerCase() === target) return { zip, entry };
  }

  await zip.close();
  return null;
}

/** The whole parsed pack, for the inspector and later for the game itself. Parsing an
 *  80 KB document per request is cheaper than keeping a second copy on disk in step with
 *  the first. */
export async function readPack(packId: string): Promise<Pack> {
  const zip = await yauzl.open(packPath(packId)).catch(() => {
    throw new PackNotFound(packId);
  });
  try {
    for await (const entry of zip) {
      if (entry.filename.toLowerCase() !== CONTENT_ENTRY) continue;
      const chunks: Buffer[] = [];
      for await (const chunk of await entry.openReadStream()) chunks.push(chunk as Buffer);
      return parsePackage(Buffer.concat(chunks).toString('utf8'));
    }
  } finally {
    await zip.close();
  }
  throw new PackNotFound(packId);
}

/** One file of a stored pack, whole — a small one, such as a module's manifest; null when the
 *  pack hasn't got it. */
export async function readPackFile(packId: string, wanted: string): Promise<Buffer | null> {
  const found = await findEntry(packPath(packId), wanted).catch(() => null);
  if (!found) return null;
  const { zip, entry } = found;
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of await entry.openReadStream()) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  } finally {
    await zip.close();
  }
}

/** Reads one entry out of the archive without unpacking it. Zip entries are deflated, so
 *  a byte range is served by reading from the start and skipping — which is what a video
 *  seeking in the inspector needs, and the files are small enough for that to be fine. */
async function streamEntry(
  entry: Entry,
  res: ServerResponse,
  range: { start: number; end: number } | null,
): Promise<void> {
  const stream = await entry.openReadStream();
  let position = 0;

  for await (const chunk of stream) {
    const buffer = chunk as Buffer;
    const chunkStart = position;
    position += buffer.byteLength;

    if (range === null) {
      if (!res.write(buffer)) await new Promise((resolve) => res.once('drain', resolve));
      continue;
    }
    if (position <= range.start) continue;
    if (chunkStart > range.end) break;

    const from = Math.max(0, range.start - chunkStart);
    const to = Math.min(buffer.byteLength, range.end - chunkStart + 1);
    if (!res.write(buffer.subarray(from, to))) {
      await new Promise((resolve) => res.once('drain', resolve));
    }
  }

  res.end();
}

function parseRange(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  const start = rawStart === '' ? Math.max(0, size - Number(rawEnd)) : Number(rawStart);
  const end = rawStart === '' || rawEnd === '' ? size - 1 : Number(rawEnd);
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) return null;

  return { start, end: Math.min(end, size - 1) };
}

/** Serves one file out of a stored pack. */
export async function serveMedia(
  packId: string,
  wanted: string,
  rangeHeader: string | undefined,
  res: ServerResponse,
): Promise<void> {
  const found = await findEntry(packPath(packId), wanted).catch(() => {
    throw new PackNotFound(packId);
  });
  if (!found) throw new PackNotFound(`${packId}/${wanted}`);

  const { zip, entry } = found;
  try {
    const size = entry.uncompressedSize;
    const range = parseRange(rangeHeader, size);
    const headers: Record<string, string> = {
      ...STRANGERS_BYTES_HEADERS,
      'content-type': contentTypeFor(entry.filename),
      'accept-ranges': 'bytes',
      // A pack is content-addressed, so its files can never change under a client.
      'cache-control': 'private, max-age=31536000, immutable',
    };

    if (range) {
      res.writeHead(206, {
        ...headers,
        'content-range': `bytes ${range.start}-${range.end}/${size}`,
        'content-length': String(range.end - range.start + 1),
      });
    } else {
      res.writeHead(200, { ...headers, 'content-length': String(size) });
    }

    await streamEntry(entry, res, range);
  } finally {
    await zip.close();
  }
}
