import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { summarize } from '../diagnostics/summary.ts';
import { roomLogDir } from '../diagnostics/writer.ts';
import { ContentType, NO_STORE } from '../httpHeaders.ts';
import { roomById } from '../rooms/store.ts';
import { gamePage } from './gamePage.ts';
import { statsPage } from './page.ts';
import { snapshot } from './snapshot.ts';

export const STATS_PAGE_PATH = '/stats';
export const STATS_JSON_PATH = '/api/stats';
/** `/stats/game/<room id>`: one game's diagnostics, read for a person. */
const GAME_PAGE = /^\/stats\/game\/([0-9a-f-]{36})$/;

function digest(text: string): Buffer {
  return createHash('sha256').update(text).digest();
}

/** Whether `given` is the stats key set for this server (D-164). With none set the page does
 *  not exist. Compared in constant time, so the key can't be guessed letter by letter. */
export function isStatsKey(given: string | null, key = process.env.SVOYAK_STATS_KEY): boolean {
  if (!key || given === null) return false;
  return timingSafeEqual(digest(given), digest(key));
}

const HEADERS = { ...NO_STORE, 'referrer-policy': 'no-referrer' };

/** A game's log, summarized; null when the server keeps none for it. */
function gameSummary(roomId: string) {
  try {
    return summarize(readFileSync(join(roomLogDir(), `${roomId}.jsonl`), 'utf8'));
  } catch {
    return null;
  }
}

/** `/stats?key=…` as a page, `/api/stats?key=…` as JSON, `/stats/game/<room>?key=…` one
 *  game's diagnostics. Anything without the key is told there is nothing here, as for any
 *  address the server doesn't know. */
export function statsRoute(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  const asPage = url.pathname === STATS_PAGE_PATH;
  const game = GAME_PAGE.exec(url.pathname);
  if (req.method !== 'GET' || (!asPage && !game && url.pathname !== STATS_JSON_PATH)) {
    return false;
  }

  if (!isStatsKey(url.searchParams.get('key'))) {
    res.writeHead(404).end();
    return true;
  }

  if (game) {
    const roomId = game[1] ?? '';
    const room = roomById(roomId);
    const title = room ? `${room.name} — ${room.pin}` : roomId;
    res.writeHead(200, { ...HEADERS, 'content-type': ContentType.html });
    res.end(gamePage(title, gameSummary(roomId)));
    return true;
  }

  const stats = snapshot();
  if (asPage) {
    res.writeHead(200, { ...HEADERS, 'content-type': ContentType.html });
    res.end(statsPage(stats, url.searchParams.get('key') ?? ''));
  } else {
    res.writeHead(200, { ...HEADERS, 'content-type': ContentType.json });
    res.end(JSON.stringify(stats));
  }
  return true;
}
