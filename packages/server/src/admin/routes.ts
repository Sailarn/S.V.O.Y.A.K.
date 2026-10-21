import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { summarize } from '../diagnostics/summary.ts';
import { roomLogDir } from '../diagnostics/writer.ts';
import { clientAddress } from '../limits/address.ts';
import { gameRow, recentGames, samplesSince } from '../metrics/history.ts';
import { snapshot } from '../metrics/snapshot.ts';
import { closeRoom } from '../rooms/live/membership.ts';
import { everyRoom, roomById } from '../rooms/store.ts';
import { finishLogin, startLogin } from './login.ts';
import { closeSession, isSession, SESSION_TTL_MS } from './sessions.ts';

const ADMIN_API = '/api/admin/';
const COOKIE = 'svoyak_admin';
/** An admin request's body is a few fields; anything bigger is not one. */
const MAX_BODY_BYTES = 4096;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** Each chart's span, and the bucket its points are gathered into. */
const RANGES: Record<string, { spanMs: number; bucketMs: number }> = {
  hour: { spanMs: HOUR_MS, bucketMs: MINUTE_MS },
  day: { spanMs: DAY_MS, bucketMs: 10 * MINUTE_MS },
  week: { spanMs: 7 * DAY_MS, bucketMs: HOUR_MS },
  month: { spanMs: 30 * DAY_MS, bucketMs: 6 * HOUR_MS },
};
const GAMES_LISTED = 200;
const GAME_PATH = /^games\/([0-9a-f-]{36})(\/close)?$/;

const NO_STORE = { 'cache-control': 'no-store' };

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { ...NO_STORE, 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function sessionOf(req: IncomingMessage): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === COOKIE) return value.join('=');
  }
  return undefined;
}

/** The session cookie: never readable by the page, never sent from another site, and only
 *  over HTTPS on a server that has it. */
function sessionCookie(token: string, maxAgeSeconds: number): string {
  const secure = process.env.SVOYAK_PUBLIC_URL?.startsWith('https:') ? '; Secure' : '';
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  // A form from another site can't send JSON: one more wall besides the cookie's own.
  if (!req.headers['content-type']?.startsWith('application/json')) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

async function login(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJson(req);
  if (!body) return json(res, 400, { error: 'bad request' });
  const started = await startLogin({
    user: text(body.user),
    password: text(body.password),
    address: clientAddress(req),
  });
  if (started.ok) return json(res, 200, { challenge: started.challenge });
  const status = { wrong: 401, tooMany: 429, unsent: 503 }[started.why];
  json(res, status, { error: started.why });
}

async function verify(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJson(req);
  const session = body ? finishLogin(text(body.challenge), text(body.code)) : null;
  if (!session) return json(res, 401, { error: 'wrong' });
  res.writeHead(204, { ...NO_STORE, 'set-cookie': sessionCookie(session, SESSION_TTL_MS / 1000) });
  res.end();
}

function gameDetail(roomId: string) {
  let log: string | null = null;
  try {
    log = readFileSync(join(roomLogDir(), `${roomId}.jsonl`), 'utf8');
  } catch {
    // No log: the server writes one only with diagnostics on, and deletes it with the room.
  }
  return {
    game: gameRow(roomId),
    live: roomById(roomId) !== undefined,
    log: log ? summarize(log) : null,
  };
}

/** What the signed-in owner may read and do. */
async function signedIn(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method === 'GET' && path === 'overview') return json(res, 200, snapshot());
  if (req.method === 'GET' && path === 'history') {
    const range = RANGES[url.searchParams.get('range') ?? 'day'] ?? RANGES.day;
    if (!range) return json(res, 400, { error: 'bad range' });
    return json(res, 200, { samples: samplesSince(Date.now() - range.spanMs, range.bucketMs) });
  }
  if (req.method === 'GET' && path === 'games') {
    return json(res, 200, { live: snapshot().games, played: recentGames(GAMES_LISTED) });
  }
  if (req.method === 'POST' && path === 'games/close-empty') {
    if (!(await readJson(req))) return json(res, 400, { error: 'bad request' });
    const empty = everyRoom().filter((room) => !room.members.some((member) => member.connected));
    for (const room of empty) closeRoom(room.roomId, 'owner');
    return json(res, 200, { closed: empty.length });
  }
  const game = GAME_PATH.exec(path);
  if (game && req.method === 'GET' && !game[2]) return json(res, 200, gameDetail(game[1] ?? ''));
  if (game && req.method === 'POST' && game[2]) {
    if (!(await readJson(req))) return json(res, 400, { error: 'bad request' });
    const roomId = game[1] ?? '';
    if (!roomById(roomId)) return json(res, 404, { error: 'gone' });
    closeRoom(roomId, 'owner');
    return json(res, 200, { closed: 1 });
  }
  json(res, 404, { error: 'not found' });
}

/** `/api/admin/…` (D-165): signing in and out for anyone, everything else for a session. */
export function adminRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (!url.pathname.startsWith(ADMIN_API)) return false;
  const path = url.pathname.slice(ADMIN_API.length);
  const session = sessionOf(req);

  const handled = (async () => {
    if (req.method === 'POST' && path === 'login') return login(req, res);
    if (req.method === 'POST' && path === 'verify') return verify(req, res);
    if (req.method === 'POST' && path === 'logout') {
      closeSession(session);
      res.writeHead(204, { ...NO_STORE, 'set-cookie': sessionCookie('', 0) });
      return res.end();
    }
    if (!isSession(session)) return json(res, 401, { error: 'signed out' });
    if (req.method === 'GET' && path === 'me') return json(res, 200, { signedIn: true });
    return signedIn(req, res, path);
  })();
  handled.catch(() => {
    if (!res.headersSent) json(res, 500, { error: 'failed' });
  });
  return true;
}
