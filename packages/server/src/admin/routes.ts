import type { IncomingMessage, ServerResponse } from 'node:http';
import { ADMIN_API_PATH, AdminEndpoint, ServiceMode, ServiceStopper } from '@svoyak/protocol';
import { brakeGb, serviceState, setBrakeGb, setServiceMode } from '../control/service.ts';
import { clientAddress } from '../limits/address.ts';
import { gamesCsv, samplesCsv } from '../metrics/csvExport.ts';
import { recentGames } from '../metrics/gameHistory.ts';
import { monthSummaries } from '../metrics/months.ts';
import { periodSummary } from '../metrics/periodSummary.ts';
import { samplesSince } from '../metrics/samples.ts';
import { sigameStats } from '../metrics/sigame.ts';
import { snapshot } from '../metrics/snapshot.ts';
import { closeEmptyGames, closeGame, gameDetail, gameLog } from './games.ts';
import { logIn } from './login.ts';
import { rangeOf } from './ranges.ts';
import {
  csv,
  HttpStatus,
  json,
  jsonLines,
  noContent,
  readJson,
  sessionCookie,
  sessionOf,
} from './reply.ts';
import { closeSession, isSession, SESSION_TTL_MS } from './sessions.ts';

const GAMES_LISTED = 200;
const GAME_PATH = /^games\/([0-9a-f-]{36})(?:\/(close|log))?$/;
const MS_PER_SECOND = 1000;

type Handler = (req: IncomingMessage, res: ServerResponse, url: URL) => unknown;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

async function login(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJson(req);
  if (!body) return json(res, HttpStatus.badRequest, { error: 'bad request' });
  const result = logIn({
    user: text(body.user),
    password: text(body.password),
    address: clientAddress(req),
  });
  if (!result.ok) {
    const status = result.why === 'wrong' ? HttpStatus.unauthorized : HttpStatus.tooMany;
    return json(res, status, { error: result.why });
  }
  noContent(res, sessionCookie(result.session, SESSION_TTL_MS / MS_PER_SECOND));
}

/** A change asks for a JSON body, so another site's form can't make one. */
function change(act: () => number | null): Handler {
  return async (req, res) => {
    if (!(await readJson(req))) return json(res, HttpStatus.badRequest, { error: 'bad request' });
    const closed = act();
    if (closed === null) return json(res, HttpStatus.notFound, { error: 'gone' });
    json(res, HttpStatus.ok, { closed });
  };
}

const MODES: ReadonlySet<string> = new Set(Object.values(ServiceMode));

function isMode(value: unknown): value is ServiceMode {
  return typeof value === 'string' && MODES.has(value);
}

/** Opens the server, stops new games, or pauses everything (D-169). */
async function setMode(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const mode = (await readJson(req))?.mode;
  if (!isMode(mode)) return json(res, HttpStatus.badRequest, { error: 'bad request' });
  setServiceMode(mode, ServiceStopper.owner);
  json(res, HttpStatus.ok, serviceState());
}

/** Sets the traffic brake's level in GB; 0 switches it off. */
async function setBrake(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const gb = (await readJson(req))?.gb;
  if (typeof gb !== 'number' || !Number.isFinite(gb) || gb < 0) {
    return json(res, HttpStatus.badRequest, { error: 'bad request' });
  }
  setBrakeGb(gb);
  json(res, HttpStatus.ok, { brakeGb: brakeGb() });
}

/** What the signed-in owner may read and do, by method and address. */
const SIGNED_IN: Record<string, Handler> = {
  [`GET ${AdminEndpoint.me}`]: (_req, res) => json(res, HttpStatus.ok, { signedIn: true }),
  [`GET ${AdminEndpoint.overview}`]: (_req, res) => json(res, HttpStatus.ok, snapshot()),
  [`GET ${AdminEndpoint.history}`]: (_req, res, url) => {
    const range = rangeOf(url);
    const samples = samplesSince(Date.now() - range.spanMs, range.bucketMs);
    json(res, HttpStatus.ok, { samples });
  },
  [`GET ${AdminEndpoint.summary}`]: (_req, res, url) =>
    json(res, HttpStatus.ok, periodSummary(Date.now() - rangeOf(url).spanMs)),
  [`GET ${AdminEndpoint.games}`]: (_req, res) =>
    json(res, HttpStatus.ok, { live: snapshot().games, played: recentGames(GAMES_LISTED) }),
  [`POST ${AdminEndpoint.closeEmpty}`]: change(closeEmptyGames),
  [`GET ${AdminEndpoint.months}`]: (_req, res) => json(res, HttpStatus.ok, monthSummaries()),
  [`GET ${AdminEndpoint.sigame}`]: (_req, res) => json(res, HttpStatus.ok, sigameStats()),
  [`GET ${AdminEndpoint.exportSamples}`]: (_req, res, url) =>
    csv(res, 'svoyak-minutes.csv', samplesCsv(Date.now() - rangeOf(url).spanMs)),
  [`GET ${AdminEndpoint.exportGames}`]: (_req, res) => csv(res, 'svoyak-games.csv', gamesCsv()),
  [`POST ${AdminEndpoint.control}`]: setMode,
  [`POST ${AdminEndpoint.brake}`]: setBrake,
};

/** `games/<room>` reads a game back; `games/<room>/log` hands over its whole log, to read or
 *  (`?download=1`) to save (D-207); `games/<room>/close` closes it. */
function gameHandler(method: string | undefined, path: string): Handler | undefined {
  const [, roomId = '', action] = GAME_PATH.exec(path) ?? [];
  if (!roomId) return undefined;
  if (method === 'GET' && !action) {
    return (_req, res) => json(res, HttpStatus.ok, gameDetail(roomId));
  }
  if (method === 'GET' && action === 'log') {
    return (_req, res, url) => {
      const body = gameLog(roomId);
      if (body === null) return json(res, HttpStatus.notFound, { error: 'no log' });
      const download = url.searchParams.get('download') === '1';
      return jsonLines(res, { name: `svoyak-game-${roomId}.jsonl`, body, download });
    };
  }
  if (method === 'POST' && action === 'close') return change(() => (closeGame(roomId) ? 1 : null));
  return undefined;
}

function signOut(req: IncomingMessage, res: ServerResponse): void {
  closeSession(sessionOf(req));
  noContent(res, sessionCookie('', 0));
}

async function answer(req: IncomingMessage, res: ServerResponse, url: URL): Promise<unknown> {
  const path = url.pathname.slice(ADMIN_API_PATH.length + 1);
  const route = `${req.method} ${path}`;
  if (route === `POST ${AdminEndpoint.login}`) return login(req, res);
  if (route === `POST ${AdminEndpoint.logout}`) return signOut(req, res);
  if (!isSession(sessionOf(req))) {
    return json(res, HttpStatus.unauthorized, { error: 'signed out' });
  }
  const handler = SIGNED_IN[route] ?? gameHandler(req.method, path);
  if (!handler) return json(res, HttpStatus.notFound, { error: 'not found' });
  return handler(req, res, url);
}

/** `/api/admin/…` (D-165): signing in and out for anyone, everything else for a session. */
export function adminRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (!url.pathname.startsWith(`${ADMIN_API_PATH}/`)) return false;
  answer(req, res, url).catch(() => {
    if (!res.headersSent) json(res, HttpStatus.failed, { error: 'failed' });
  });
  return true;
}
