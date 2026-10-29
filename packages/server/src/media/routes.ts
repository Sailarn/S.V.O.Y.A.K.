import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import {
  CONVERT_IF_NEEDED_PARAM,
  CONVERT_TARGET_PARAM,
  CONVERT_TARGETS,
  type ConvertTarget,
  MEDIA_ABILITIES_PATH,
  MEDIA_CONVERT_PATH,
  MEDIA_EDIT_PATH,
  MEDIA_FETCH_PATH,
  type MediaAbilities,
  MediaFetchRequest,
} from '@svoyak/protocol';
import { clientAddress } from '../limits/address.ts';
import { countFetched, takeConvertTurn, takeFetchTurn } from '../limits/gates.ts';
import { MAX_FETCH_BYTES, openLink, reasonOf } from '../packs/fetchExternal.ts';
import { contentTypeFor, STRANGERS_BYTES_HEADERS } from '../packs/serve.ts';
import { fail, refuse, sendJson } from '../reply.ts';
import { ByteCap, jsonBodyOf, saveBody } from '../requestBody.ts';
import { editRoute } from './editRoute.ts';
import { convert, hasFfmpeg } from './ffmpeg.ts';

/** The largest file the helper takes to convert. */
export const MAX_CONVERT_BYTES = 300 * 1024 * 1024;

const ONLY_WEB_LINKS = 'Only an http or https address can be downloaded.';
const ONLY_MEDIA = 'It is not a picture, a sound or a video.';
const TOO_LARGE = `It is larger than ${MAX_FETCH_BYTES / 1024 / 1024} MB.`;

const CONTENT_TYPES: Record<ConvertTarget, string> = {
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  png: 'image/png',
};

const MEDIA_TYPE = /^(image|audio|video)\//;
const UNNAMED_TYPES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

/** Only a picture, a sound or a video comes through (D-187): by what its server calls it, or,
 *  when that says nothing, by the link's own extension. Never a page. */
export function isMedia(link: string, contentType: string | null): boolean {
  const declared = (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (MEDIA_TYPE.test(declared)) return true;
  return UNNAMED_TYPES.has(declared) && MEDIA_TYPE.test(contentTypeFor(new URL(link).pathname));
}

async function linkOf(req: IncomingMessage): Promise<string | null> {
  try {
    const parsed = MediaFetchRequest.safeParse(await jsonBodyOf(req));
    return parsed.success ? parsed.data.url : null;
  } catch {
    return null;
  }
}

/** The link's bytes passed straight through, never held whole (D-187): the machine has
 *  little memory, and the games need it. */
async function passOn(link: string, res: ServerResponse, cap: ByteCap): Promise<void> {
  let opened: Awaited<ReturnType<typeof openLink>>;
  try {
    opened = await openLink(link);
  } catch (error) {
    fail(res, 502, reasonOf(error));
    return;
  }
  const { response, contentType } = opened;
  const declaredBytes = Number(response.headers['content-length'] ?? 0);
  if (!isMedia(link, contentType)) {
    response.destroy();
    fail(res, 415, ONLY_MEDIA);
    return;
  }
  if (declaredBytes > MAX_FETCH_BYTES) {
    response.destroy();
    fail(res, 413, TOO_LARGE);
    return;
  }
  res.writeHead(200, {
    ...STRANGERS_BYTES_HEADERS,
    'content-type': contentType ?? 'application/octet-stream',
  });
  try {
    await pipeline(response, cap, res);
  } catch {
    // Too large, too slow, or the editor went away: the half-sent answer is cut off.
    res.destroy();
  }
}

async function fetchRoute(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const address = clientAddress(req);
  const turn = takeFetchTurn(address);
  if (!turn.ok) {
    refuse(req, res, turn.refusal);
    return;
  }
  const cap = new ByteCap(MAX_FETCH_BYTES);
  try {
    const link = await linkOf(req);
    if (link === null) fail(res, 400, ONLY_WEB_LINKS);
    else await passOn(link, res, cap);
  } finally {
    turn.release();
    countFetched(address, cap.bytes);
  }
}

type Conversion =
  | { ok: true; output: string | null }
  | { ok: false; status: 413 | 415; message: string };

/** The request's file, written to `folder` as it comes — never into memory — and converted
 *  there: the result's path, or null when nothing needed doing. */
async function convertIn(
  folder: string,
  req: IncomingMessage,
  wanted: { target: ConvertTarget; ifNeeded: boolean },
): Promise<Conversion> {
  const source = join(folder, 'source');
  try {
    await saveBody(req, source, MAX_CONVERT_BYTES);
  } catch {
    return { ok: false, status: 413, message: 'The file is too large to convert.' };
  }
  try {
    return { ok: true, output: await convert(source, wanted.target, wanted.ifNeeded) };
  } catch {
    return { ok: false, status: 415, message: 'ffmpeg could not read the file.' };
  }
}

async function convertRoute(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const target = CONVERT_TARGETS.find(
    (each) => each === url.searchParams.get(CONVERT_TARGET_PARAM),
  );
  if (!target) {
    fail(res, 400, `Convert to one of: ${CONVERT_TARGETS.join(', ')}.`);
    return;
  }
  if (!(await hasFfmpeg())) {
    fail(res, 503, 'ffmpeg is not installed on this machine.');
    return;
  }
  const turn = takeConvertTurn(clientAddress(req));
  if (!turn.ok) {
    refuse(req, res, turn.refusal);
    return;
  }
  const folder = await mkdtemp(join(tmpdir(), 'svoyak-media-'));
  try {
    const ifNeeded = url.searchParams.get(CONVERT_IF_NEEDED_PARAM) === '1';
    // The turn is the ffmpeg's; sending its result from the disk is the next one's no longer.
    const conversion = await convertIn(folder, req, { target, ifNeeded }).finally(turn.release);
    if (!conversion.ok) fail(res, conversion.status, conversion.message);
    else if (!conversion.output) res.writeHead(204).end();
    else {
      res.writeHead(200, { ...STRANGERS_BYTES_HEADERS, 'content-type': CONTENT_TYPES[target] });
      await pipeline(createReadStream(conversion.output), res).catch(() => res.destroy());
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** The pack editor's media helper (D-112, D-122). True when the request was its. */
export function mediaRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (req.method === 'GET' && url.pathname === MEDIA_ABILITIES_PATH) {
    void hasFfmpeg().then((ffmpeg) => {
      const body: MediaAbilities = { ffmpeg };
      sendJson(res, 200, body);
    });
    return true;
  }
  if (req.method === 'POST' && url.pathname === MEDIA_FETCH_PATH) {
    void fetchRoute(req, res);
    return true;
  }
  if (req.method === 'POST' && url.pathname === MEDIA_EDIT_PATH) {
    void editRoute(req, res, url);
    return true;
  }
  if (req.method === 'POST' && url.pathname === MEDIA_CONVERT_PATH) {
    void convertRoute(req, res, url);
    return true;
  }
  return false;
}
