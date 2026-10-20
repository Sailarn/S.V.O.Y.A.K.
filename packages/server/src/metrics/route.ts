import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { statsPage } from './page.ts';
import { snapshot } from './snapshot.ts';

export const STATS_PAGE_PATH = '/stats';
export const STATS_JSON_PATH = '/api/stats';

function digest(text: string): Buffer {
  return createHash('sha256').update(text).digest();
}

/** Whether `given` is the stats key set for this server (D-164). With none set the page does
 *  not exist. Compared in constant time, so the key can't be guessed letter by letter. */
export function isStatsKey(given: string | null, key = process.env.SVOYAK_STATS_KEY): boolean {
  if (!key || given === null) return false;
  return timingSafeEqual(digest(given), digest(key));
}

/** `/stats?key=…` as a page, `/api/stats?key=…` as JSON. Anything without the key is told
 *  there is nothing here, as for any address the server doesn't know. */
export function statsRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  const asPage = url.pathname === STATS_PAGE_PATH;
  if (req.method !== 'GET' || (!asPage && url.pathname !== STATS_JSON_PATH)) return false;

  if (!isStatsKey(url.searchParams.get('key'))) {
    res.writeHead(404).end();
    return true;
  }

  const stats = snapshot();
  const headers = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
  if (asPage) {
    res.writeHead(200, { ...headers, 'content-type': 'text/html; charset=utf-8' });
    res.end(statsPage(stats));
  } else {
    res.writeHead(200, { ...headers, 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(stats));
  }
  return true;
}
