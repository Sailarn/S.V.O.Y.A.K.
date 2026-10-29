import { createHash } from 'node:crypto';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import {
  externalMedia,
  folderFor,
  MAX_MEDIA_FILE_BYTES,
  type MediaKind,
  type Pack,
} from '@svoyak/siq';
import { extensionFor } from './linkExtensions.ts';
import { guardedLookup, isPrivateAddress, privateAllowed } from './linkGuard.ts';

export { isPrivateAddress, PRIVATE_LINKS_ENV } from './linkGuard.ts';

/** A link is given this long to answer before the import moves on without it. A host
 *  waiting on a dead server is worse than a pack with one warning. */
export const FETCH_TIMEOUT_MS = 30_000;
/** No single linked file may be larger than a file inside a pack (D-188); packs themselves
 *  cap at 200 MB. */
export const MAX_FETCH_BYTES = MAX_MEDIA_FILE_BYTES;
/** How many redirects a link may take before it counts as broken. */
const MAX_REDIRECTS = 5;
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

/** One request, answered or refused: http and https only, and an address written straight
 *  into the link checked here, since no lookup happens for it. */
function requestOnce(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return Promise.reject(new Error('only http and https links can be downloaded'));
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) !== 0 && !privateAllowed() && isPrivateAddress(host)) {
    return Promise.reject(new Error('it points inside a private network'));
  }
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const outgoing = send(url, { lookup: guardedLookup, signal }, resolve);
    outgoing.on('error', reject);
    outgoing.end();
  });
}

async function readCapped(response: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of response) {
    const buffer = Buffer.from(chunk as Uint8Array);
    total += buffer.byteLength;
    if (total > limit) {
      response.destroy();
      throw new Error(`larger than ${Math.round(limit / 1024 / 1024)} MB`);
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

/** A link's answer, its body still to be read, and what its server says it is: following
 *  redirects — each one checked as the link was, so none leads inside — within the time limit,
 *  which runs on through the reading. Throws, with a reason a person can read, when it won't
 *  come. */
export async function openLink(
  link: string,
): Promise<{ response: IncomingMessage; contentType: string | null }> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  let url = new URL(link);
  for (let redirects = 0; ; redirects += 1) {
    const response = await requestOnce(url, signal);
    const status = response.statusCode ?? 0;
    const location = response.headers.location;
    if (status >= 300 && status < 400 && location) {
      response.resume();
      if (redirects >= MAX_REDIRECTS) throw new Error('it redirects too many times');
      url = new URL(location, url);
      continue;
    }
    if (status < 200 || status >= 300) {
      response.resume();
      throw new Error(`the server answered ${status}`);
    }
    return { response, contentType: response.headers['content-type'] ?? null };
  }
}

/** A link's bytes and what its server says they are, within the time and size limits. Shared
 *  by the game's import and the editor's helper (D-122). */
export async function downloadLink(
  link: string,
): Promise<{ bytes: Buffer; contentType: string | null }> {
  const { response, contentType } = await openLink(link);
  return { bytes: await readCapped(response, MAX_FETCH_BYTES), contentType };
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

/** How many of a pack's links download at once, and how much they may come to together —
 *  a pack of ten thousand links is one upload, not ten thousand at once in memory. */
export const LINK_LIMITS = { parallel: 6, totalBytes: 200 * 1024 * 1024 };

/** Downloads everything a pack links to on the open internet, a few at a time, until they
 *  come to the pack's own cap. Nothing here throws: a link that will not come stays a link,
 *  and the host is told (D-46). */
export async function fetchExternalMedia(
  pack: Pack,
  limits: { parallel: number; totalBytes: number } = LINK_LIMITS,
): Promise<FetchOutcome> {
  const links = externalMedia(pack);
  const fetched: FetchedFile[] = [];
  const failed: FailedFetch[] = [];
  let total = 0;
  let next = 0;

  const worker = async () => {
    for (let link = links[next++]; link; link = links[next++]) {
      if (total > limits.totalBytes) {
        failed.push({ url: link.url, reason: "the pack's links come to more than it may hold" });
        continue;
      }
      try {
        const file = await fetchOne(link.url, link.kind);
        total += file.bytes.byteLength;
        fetched.push(file);
      } catch (error) {
        failed.push({ url: link.url, reason: reasonOf(error) });
      }
    }
  };
  await Promise.all(Array.from({ length: limits.parallel }, worker));

  const order = (url: string) => links.findIndex((link) => link.url === url);
  fetched.sort((one, other) => order(one.url) - order(other.url));
  failed.sort((one, other) => order(one.url) - order(other.url));
  return { fetched, failed };
}
