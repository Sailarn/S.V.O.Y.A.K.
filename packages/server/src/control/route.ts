import type { IncomingMessage, ServerResponse } from 'node:http';
import { PACKS_PATH, SERVICE_PATH } from '@svoyak/protocol';
import { ContentType, NO_STORE } from '../httpHeaders.ts';
import { isPaused, serviceState } from './service.ts';

const MEDIA_PART = '/media/';
const UNAVAILABLE = 503;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { ...NO_STORE, 'content-type': ContentType.json });
  res.end(JSON.stringify(body));
}

/** The service's own part of every request (D-169): `GET /api/service` says whether the
 *  server takes games, and while it is paused a pack's media is not served. Whether it
 *  answered. */
export function serviceRoute(req: IncomingMessage, res: ServerResponse): boolean {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (req.method === 'GET' && path === SERVICE_PATH) {
    json(res, 200, serviceState());
    return true;
  }
  if (isPaused() && path.startsWith(`${PACKS_PATH}/`) && path.includes(MEDIA_PART)) {
    json(res, UNAVAILABLE, { error: 'paused' });
    return true;
  }
  return false;
}
