import type { IncomingMessage, ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { HEALTH_PATH, type HealthResponse, NETWORK_PATH, type NetworkInfo } from '@svoyak/protocol';
import { appRoute } from './app.ts';
import { mediaRoute } from './media/routes.ts';
import { networkInfo } from './network.ts';
import { packsRoute } from './packs/routes.ts';
import { sendJson } from './reply.ts';
import { roomsRoute } from './rooms/routes.ts';

export function handleHttp(req: IncomingMessage, res: ServerResponse): void {
  if (req.method === 'GET' && req.url === NETWORK_PATH) {
    const body: NetworkInfo = networkInfo(process.env.SVOYAK_PUBLIC_URL, networkInterfaces());
    sendJson(res, 200, body);
    return;
  }

  if (req.method === 'GET' && req.url === HEALTH_PATH) {
    const body: HealthResponse = { ok: true, serverTime: Date.now() };
    sendJson(res, 200, body);
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  if (packsRoute(req, res, url)) return;
  if (roomsRoute(req, res, url)) return;
  if (mediaRoute(req, res, url)) return;
  // Last: the API's routes win, and only what none of them claims is the app's (D-130).
  if (appRoute(req, res, url)) return;

  res.writeHead(404).end();
}
