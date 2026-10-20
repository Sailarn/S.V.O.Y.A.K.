import { createHash } from 'node:crypto';
import { type LookupAddress, lookup } from 'node:dns';
import { request as httpRequest, type IncomingMessage, type RequestOptions } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { externalMedia, folderFor, type MediaKind, type Pack } from '@svoyak/siq';

/** A link is given this long to answer before the import moves on without it. A host
 *  waiting on a dead server is worse than a pack with one warning. */
export const FETCH_TIMEOUT_MS = 30_000;
/** No single linked file may be larger than this; packs themselves cap at 200 MB. */
export const MAX_FETCH_BYTES = 50 * 1024 * 1024;
/** How many redirects a link may take before it counts as broken. */
const MAX_REDIRECTS = 5;
/** Lets links reach this machine and its network — for a server whose packs link to its own
 *  LAN, and for the tests' stand-in internet. Off, a link only reaches the open internet. */
export const PRIVATE_LINKS_ENV = 'SVOYAK_LINKS_PRIVATE';

/** Addresses a link from a stranger's pack must never reach: this machine, the private
 *  networks around it, the cloud's metadata service, and everything not routable. */
const PRIVATE_V4 = new BlockList();
const PRIVATE_V6 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  PRIVATE_V4.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 127],
  ['::ffff:0:0', 96],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  PRIVATE_V6.addSubnet(network, prefix, 'ipv6');
}

const privateAllowed = () => process.env[PRIVATE_LINKS_ENV] === 'allow';

/** Whether an address is one a link may not reach. An IPv4 address written as IPv6 is
 *  judged as the IPv4 one it is; two lists, since one would judge every IPv4 address by the
 *  IPv6 rules too. */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return PRIVATE_V4.check(mapped, 'ipv4');
  const family = isIP(address);
  if (family === 0) return true;
  return family === 4 ? PRIVATE_V4.check(address, 'ipv4') : PRIVATE_V6.check(address, 'ipv6');
}

/** The name lookup a link's connection makes, refusing an answer that points inside — at
 *  connect time, so a name can't pass the check and then resolve somewhere else. */
const guardedLookup: RequestOptions['lookup'] = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, '', 0);
    if (!privateAllowed() && addresses.some(({ address }) => isPrivateAddress(address))) {
      return callback(new Error('it points inside a private network'), '', 0);
    }
    const [first] = addresses;
    if (options.all) return callback(null, addresses);
    return callback(null, first?.address ?? '', first?.family ?? 4);
  });
};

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

/** A link's bytes and what its server says they are: within the time and size limits,
 *  following redirects — each one checked as the link was, so none leads inside. Throws,
 *  with a reason a person can read, when it won't come. Shared by the game's import and the
 *  editor's helper (D-122). */
export async function downloadLink(
  link: string,
): Promise<{ bytes: Buffer; contentType: string | null }> {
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
    return {
      bytes: await readCapped(response, MAX_FETCH_BYTES),
      contentType: response.headers['content-type'] ?? null,
    };
  }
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
