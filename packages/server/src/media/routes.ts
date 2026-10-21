import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  CONVERT_IF_NEEDED_PARAM,
  CONVERT_TARGET_PARAM,
  CONVERT_TARGETS,
  type ConvertTarget,
  MEDIA_ABILITIES_PATH,
  MEDIA_CONVERT_PATH,
  MEDIA_FETCH_PATH,
  type MediaAbilities,
  MediaFetchRequest,
} from '@svoyak/protocol';
import { downloadLink, reasonOf } from '../packs/fetchExternal.ts';
import { STRANGERS_BYTES_HEADERS } from '../packs/serve.ts';
import { fail, sendJson } from '../reply.ts';
import { bodyOf, jsonBodyOf } from '../requestBody.ts';
import { convert, hasFfmpeg } from './ffmpeg.ts';

/** The largest file the helper takes to convert. */
export const MAX_CONVERT_BYTES = 300 * 1024 * 1024;

const ONLY_WEB_LINKS = 'Only an http or https address can be downloaded.';

const CONTENT_TYPES: Record<ConvertTarget, string> = {
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  png: 'image/png',
};

async function fetchRoute(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let url: string;
  try {
    const parsed = MediaFetchRequest.safeParse(await jsonBodyOf(req));
    if (!parsed.success) {
      fail(res, 400, ONLY_WEB_LINKS);
      return;
    }
    url = parsed.data.url;
  } catch {
    fail(res, 400, ONLY_WEB_LINKS);
    return;
  }
  try {
    const { bytes, contentType } = await downloadLink(url);
    res.writeHead(200, {
      ...STRANGERS_BYTES_HEADERS,
      'content-type': contentType ?? 'application/octet-stream',
    });
    res.end(bytes);
  } catch (error) {
    fail(res, 502, reasonOf(error));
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
  let input: Buffer;
  try {
    input = await bodyOf(req, MAX_CONVERT_BYTES);
  } catch {
    fail(res, 413, 'The file is too large to convert.');
    return;
  }
  try {
    const converted = await convert(
      input,
      target,
      url.searchParams.get(CONVERT_IF_NEEDED_PARAM) === '1',
    );
    if (!converted) {
      res.writeHead(204).end();
      return;
    }
    res.writeHead(200, { ...STRANGERS_BYTES_HEADERS, 'content-type': CONTENT_TYPES[target] });
    res.end(converted);
  } catch {
    fail(res, 415, 'ffmpeg could not read the file.');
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
  if (req.method === 'POST' && url.pathname === MEDIA_CONVERT_PATH) {
    void convertRoute(req, res, url);
    return true;
  }
  return false;
}
