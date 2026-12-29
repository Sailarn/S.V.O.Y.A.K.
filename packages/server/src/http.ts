import type { IncomingMessage, ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { HEALTH_PATH, type HealthResponse, NETWORK_PATH, type NetworkInfo } from '@svoyak/protocol';
import { adminRoute } from './admin/routes.ts';
import { adminAppRoute, appRoute, isApiPath } from './app.ts';
import { serviceRoute } from './control/route.ts';
import { mediaRoute } from './media/routes.ts';
import { noteError } from './metrics/errors.ts';
import { networkInfo } from './network.ts';
import { packsRoute } from './packs/routes.ts';
import { fail, sendJson } from './reply.ts';
import { roomsRoute } from './rooms/routes.ts';

function route(req: IncomingMessage, res: ServerResponse): void {
  const url = URL.parse(req.url ?? '/', 'http://localhost');
  if (url === null) {
    fail(res, 400, 'That is not an address.');
    return;
  }
  if (serviceRoute(req, res, url)) return;
  if (req.method === 'GET' && req.url === NETWORK_PATH) {
    const body: NetworkInfo = networkInfo(
      process.env.SVOYAK_PUBLIC_URL,
      networkInterfaces(),
      process.env.SVOYAK_LAN_ADDRESSES,
    );
    sendJson(res, 200, body);
    return;
  }

  if (req.method === 'GET' && req.url === HEALTH_PATH) {
    const body: HealthResponse = { ok: true, serverTime: Date.now() };
    sendJson(res, 200, body);
    return;
  }

  if (packsRoute(req, res, url)) return;
  if (roomsRoute(req, res, url)) return;
  if (adminRoute(req, res, url)) return;
  if (adminAppRoute(req, res, url)) return;
  if (mediaRoute(req, res, url)) return;
  // Last: the API's routes win, and only what none of them claims is the app's (D-130).
  if (appRoute(req, res, url)) return;

  if (isApiPath(url.pathname)) fail(res, 404, 'Nothing at that address.');
  else res.writeHead(404).end();
}

/** Every request is answered: a route that breaks says so, rather than leave the browser
 *  waiting on a connection nobody will write to. */
export function handleHttp(req: IncomingMessage, res: ServerResponse): void {
  try {
    route(req, res);
  } catch (error) {
    noteError(error);
    fail(res, 500, 'Something went wrong on the server.');
  }
}
