import type { ServerResponse } from 'node:http';
import { CONTENT_ENTRY, MAX_MEDIA_FILE_BYTES, type Pack, parsePackage } from '@svoyak/siq';
import yauzl, { type Entry, type Zip } from 'yauzl-promise';
import { notePackServed } from '../metrics/perRoom.ts';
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
  m4a: 'audio/mp4',
  flac: 'audio/flac',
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

/** What a request for a pack the server no longer has is told. */
export const PACK_GONE = 'That pack is no longer on the server.';

/** How many packs are kept open: the ones the games now on are playing. */
const OPEN_KEPT = 8;

/** A pack's archive, open, with its files by name — so serving one is a lookup, not a scan of
 *  the whole archive's directory. Closed once dropped from the kept ones and nobody is still
 *  reading from it. */
interface OpenPack {
  zip: Zip;
  files: Map<string, Entry>;
  readers: number;
  dropped: boolean;
}

const open = new Map<string, Promise<OpenPack>>();

/** A file's name the way the questions and the archive are matched: decoded, in one Unicode
 *  form, any case. */
function nameKey(name: string): string {
  let decoded = name;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    // A stray percent that is not an escape: compare the raw name.
  }
  return decoded.normalize('NFC').toLowerCase();
}

async function openPack(packId: string): Promise<OpenPack> {
  const zip = await yauzl.open(packPath(packId));
  const files = new Map<string, Entry>();
  for await (const entry of zip) files.set(nameKey(entry.filename), entry);
  return { zip, files, readers: 0, dropped: false };
}

function closeIfDone(pack: OpenPack): void {
  if (pack.dropped && pack.readers === 0) void pack.zip.close().catch(() => undefined);
}

function dropOpen(packId: string): void {
  const opening = open.get(packId);
  open.delete(packId);
  void opening
    ?.then((pack) => {
      pack.dropped = true;
      closeIfDone(pack);
    })
    .catch(() => undefined);
}

function openedPack(packId: string): Promise<OpenPack> {
  const kept = open.get(packId);
  if (kept) {
    open.delete(packId);
    open.set(packId, kept);
    return kept;
  }

  const opening = openPack(packId);
  open.set(packId, opening);
  opening.catch(() => open.delete(packId));
  for (const oldest of open.keys()) {
    if (open.size <= OPEN_KEPT) break;
    dropOpen(oldest);
  }
  return opening;
}

/** How many parsed packs are kept: a few games' worth, a few megabytes each. */
const PARSED_KEPT = 8;
/** Packs are content-addressed and never change once stored, so a parsed one stays right
 *  for as long as it is kept. Newest use last. */
const parsed = new Map<string, Promise<Pack>>();

async function parseStoredPack(packId: string): Promise<Pack> {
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

/** One small file of a stored pack, whole, such as a module's manifest; null when the pack
 *  hasn't got it, or when it unpacks past `maxBytes` — whatever the archive claims its size is,
 *  so a few kilobytes that unpack into gigabytes never reach memory. */
export async function readPackFile(
  packId: string,
  wanted: string,
  maxBytes: number,
): Promise<Buffer | null> {
  const pack = await openedPack(packId).catch(() => null);
  const entry = pack?.files.get(nameKey(wanted));
  if (!pack || !entry || entry.uncompressedSize > maxBytes) return null;
  pack.readers += 1;
  try {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of await entry.openReadStream()) {
      total += (chunk as Buffer).byteLength;
      if (total > maxBytes) return null;
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  } finally {
    pack.readers -= 1;
    closeIfDone(pack);
  }
}

/** A deleted pack is no longer kept parsed or open (D-162). */
export function forgetPack(packId: string): void {
  parsed.delete(packId);
  dropOpen(packId);
}

/** The whole parsed pack, for the game's every move and for the screens. Read off disk once
 *  and kept while it is among the last few used: the game asks for it on nearly every move,
 *  and parsing a big pack each time was most of what a game cost the server. Never changed
 *  by whoever gets it. */
export function readPack(packId: string): Promise<Pack> {
  const kept = parsed.get(packId);
  if (kept) {
    parsed.delete(packId);
    parsed.set(packId, kept);
    return kept;
  }

  const reading = parseStoredPack(packId);
  parsed.set(packId, reading);
  // A pack that could not be read is asked about afresh next time.
  reading.catch(() => parsed.delete(packId));
  for (const oldest of parsed.keys()) {
    if (parsed.size <= PARSED_KEPT) break;
    parsed.delete(oldest);
  }
  return reading;
}

/** Waits for room to send more; false once nobody is left to send it to. A phone gone in the
 *  middle of a file never makes room, so its going counts too. */
function roomToSend(res: ServerResponse): Promise<boolean> {
  if (res.destroyed) return Promise.resolve(false);
  return new Promise((resolve) => {
    const settle = () => {
      res.off('drain', settle);
      res.off('close', settle);
      resolve(!res.destroyed);
    };
    res.once('drain', settle);
    res.once('close', settle);
  });
}

/** Reads one entry out of the archive without unpacking it, and says how many bytes of it
 *  were sent. Zip entries are deflated, so a byte range is served by reading from the start
 *  and skipping — which is what a video seeking in the inspector needs, and the files are
 *  small enough for that to be fine. */
async function streamEntry(
  entry: Entry,
  res: ServerResponse,
  { start, end }: { start: number; end: number },
): Promise<number> {
  const stream = await entry.openReadStream();
  let position = 0;
  let sent = 0;

  for await (const chunk of stream) {
    const buffer = chunk as Buffer;
    const chunkStart = position;
    position += buffer.byteLength;
    if (position <= start) continue;
    if (chunkStart > end) break;

    const wanted = buffer.subarray(Math.max(0, start - chunkStart), end - chunkStart + 1);
    sent += wanted.byteLength;
    if (!res.write(wanted) && !(await roomToSend(res))) return sent;
  }

  res.end();
  return sent;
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
  const pack = await openedPack(packId).catch(() => {
    throw new PackNotFound(packId);
  });
  const entry = pack.files.get(nameKey(wanted));
  // A file over the hard cap is left out of the game (D-188): never sent, as if absent.
  if (!entry || entry.uncompressedSize > MAX_MEDIA_FILE_BYTES) {
    throw new PackNotFound(`${packId}/${wanted}`);
  }

  pack.readers += 1;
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

    const sent = await streamEntry(entry, res, range ?? { start: 0, end: size - 1 });
    notePackServed(packId, sent);
  } finally {
    pack.readers -= 1;
    closeIfDone(pack);
  }
}
