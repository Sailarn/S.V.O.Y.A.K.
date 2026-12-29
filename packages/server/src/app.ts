import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';

/** What a built file is sent as. */
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

/** Vite's hashed build output: a changed file gets a new name, so a copy is good forever. */
const FOREVER = 'public, max-age=31536000, immutable';

/** The built client, when the server is to serve it (D-130): `pnpm play` points
 *  `SVOYAK_CLIENT_DIR` at it; in development Vite serves the client and this stays unset. */
function clientDir(): string | null {
  const dir = process.env.SVOYAK_CLIENT_DIR;
  return dir ? resolve(dir) : null;
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** The game is never shown inside another site's page: a frame there could lay its own
 *  buttons over the host's and have them pressed. The header, not a content policy's
 *  `frame-ancestors`: a module's frame is built from the page and would inherit a policy. */
const NOT_FRAMED = { 'x-frame-options': 'DENY' };

function send(res: ServerResponse, path: string, cache: string): void {
  res.writeHead(200, {
    ...NOT_FRAMED,
    'x-content-type-options': 'nosniff',
    'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': cache,
  });
  // Whoever asked may be gone half-way: the file is closed with the answer.
  pipeline(createReadStream(path), res, () => undefined);
}

/** Serves a built app from `dir`, `path` being the address inside it: a file it has, or —
 *  for an address with no file, one of the app's own routes such as a room's link — its
 *  page. Never anything outside its folder. False when the request is not a GET, or it names
 *  a file that isn't there. */
function serveBuilt(dir: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;

  let wanted: string;
  try {
    wanted = resolve(join(dir, decodeURIComponent(path)));
  } catch {
    return false;
  }
  const inside = wanted === dir || wanted.startsWith(dir + sep);
  if (inside && isFile(wanted)) {
    send(res, wanted, wanted.startsWith(join(dir, 'assets') + sep) ? FOREVER : 'no-cache');
    return true;
  }
  // A missing file is a 404; an address without one is the app's to route.
  if (!inside || extname(path) !== '') return false;
  const page = join(dir, 'index.html');
  if (!isFile(page)) return false;
  send(res, page, 'no-cache');
  return true;
}

/** Every API address starts here; one none of the API's routes claims is no page of the app. */
const API_PREFIX = '/api/';

export function isApiPath(path: string): boolean {
  return path.startsWith(API_PREFIX);
}

/** The built client, for every address the API and the admin don't claim. */
export function appRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  const dir = clientDir();
  return dir !== null && !isApiPath(url.pathname) && serveBuilt(dir, url.pathname, req, res);
}

const ADMIN_PREFIX = '/admin';

/** The owner's admin app (D-165), a build of its own at `/admin`, so no player downloads it:
 *  `SVOYAK_ADMIN_DIR` points at it. Its data needs a session; the app itself is only a login
 *  form until then. */
export function adminAppRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  const dir = process.env.SVOYAK_ADMIN_DIR;
  const path = url.pathname;
  if (!dir || (path !== ADMIN_PREFIX && !path.startsWith(`${ADMIN_PREFIX}/`))) return false;
  return serveBuilt(resolve(dir), path.slice(ADMIN_PREFIX.length) || '/', req, res);
}
