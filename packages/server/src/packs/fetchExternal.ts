import { createHash } from 'node:crypto';
import { externalMedia, folderFor, type MediaKind, type Pack } from '@svoyak/siq';

/** A link is given this long to answer before the import moves on without it. A host
 *  waiting on a dead server is worse than a pack with one warning. */
export const FETCH_TIMEOUT_MS = 30_000;
/** No single linked file may be larger than this; packs themselves cap at 200 MB. */
export const MAX_FETCH_BYTES = 50 * 1024 * 1024;

export interface FetchedFile {
  url: string;
  kind: MediaKind;
  /** Where it now lives inside the rewritten pack. */
  entry: string;
  fileName: string;
  bytes: Buffer;
}

export interface FailedFetch {
  url: string;
  reason: string;
}

export interface FetchOutcome {
  fetched: FetchedFile[];
  failed: FailedFetch[];
}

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

function extensionFor(kind: MediaKind, url: string, contentType: string | null): string {
  const declared = EXTENSIONS[(contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? ''];
  if (declared) return declared;

  const fromUrl = new URL(url).pathname.match(/\.[a-z0-9]{1,5}$/i)?.[0];
  return fromUrl ?? FALLBACK_EXTENSION[kind];
}

async function readCapped(response: Response, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of response.body ?? []) {
    const buffer = Buffer.from(chunk as Uint8Array);
    total += buffer.byteLength;
    if (total > limit) throw new Error(`larger than ${Math.round(limit / 1024 / 1024)} MB`);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

/** A link's bytes and what its server says they are: within the time and size limits,
 *  following redirects. Throws, with a reason a person can read, when it won't come. Shared
 *  by the game's import and the editor's helper (D-122). */
export async function downloadLink(
  url: string,
): Promise<{ bytes: Buffer; contentType: string | null }> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: 'follow',
  });
  if (!response.ok) throw new Error(`the server answered ${response.status}`);
  return {
    bytes: await readCapped(response, MAX_FETCH_BYTES),
    contentType: response.headers.get('content-type'),
  };
}

async function fetchOne(url: string, kind: MediaKind): Promise<FetchedFile> {
  const { bytes, contentType } = await downloadLink(url);
  const extension = extensionFor(kind, url, contentType);
  // Content-addressed, so the same picture linked twice is stored once.
  const fileName = `${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}${extension}`;

  return { url, kind, fileName, entry: `${folderFor(kind)}/${fileName}`, bytes };
}

export function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'TimeoutError' ? 'no answer in 30 s' : error.message;
  }
  return 'could not be downloaded';
}

/** Downloads everything a pack links to on the open internet, in parallel. Nothing here
 *  throws: a link that will not come stays a link, and the host is told (D-46). */
export async function fetchExternalMedia(pack: Pack): Promise<FetchOutcome> {
  const links = externalMedia(pack);
  const fetched: FetchedFile[] = [];
  const failed: FailedFetch[] = [];

  const results = await Promise.all(
    links.map(async (link) => {
      try {
        return { ok: true as const, file: await fetchOne(link.url, link.kind) };
      } catch (error) {
        return { ok: false as const, failure: { url: link.url, reason: reasonOf(error) } };
      }
    }),
  );

  for (const result of results) {
    if (result.ok) fetched.push(result.file);
    else failed.push(result.failure);
  }

  return { fetched, failed };
}
