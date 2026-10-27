import {
  ADMIN_PREFIX,
  APP_CACHE,
  ASSETS_PREFIX,
  KEPT_CACHES,
  MEDIA_CACHE,
  mediaPackOf,
  PAGE_KEY,
} from '@/lib/offline/cacheNames';
import { rangeResponse } from '@/lib/offline/rangeResponse';

/** The service worker (D-180): the app's files and the round's preloaded media kept on the
 *  device. Built as a bundle of its own (`vite.config.ts`), so it shares no chunk with the app.
 *  The page is asked of the server first and kept for when it is slow or away; a hashed build
 *  file is kept for good; a media file the preload kept is played from here, a range at a time;
 *  everything else — the API, the socket, the admin app — goes to the network untouched. */

// The service worker's own types are not in the DOM's library; the few used here.
interface ExtendableEvent extends Event {
  waitUntil: (promise: Promise<unknown>) => void;
}
interface FetchEvent extends ExtendableEvent {
  request: Request;
  respondWith: (response: Promise<Response>) => void;
}
interface WorkerScope {
  location: Location;
  skipWaiting: () => Promise<void>;
  clients: { claim: () => Promise<void> };
  addEventListener: ((
    type: 'install' | 'activate',
    listener: (event: ExtendableEvent) => void,
  ) => void) &
    ((type: 'fetch', listener: (event: FetchEvent) => void) => void);
}

const worker = self as unknown as WorkerScope;

/** How long a launch waits on the server for the page before opening the kept one. */
const PAGE_WAIT_MS = 2_500;

worker.addEventListener('install', (event) => {
  event.waitUntil(worker.skipWaiting());
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => !KEPT_CACHES.includes(name)).map((name) => caches.delete(name)),
        ),
      )
      .then(() => worker.clients.claim()),
  );
});

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== worker.location.origin) return;

  if (mediaPackOf(url.pathname) !== null) event.respondWith(media(request));
  else if (url.pathname.startsWith(ASSETS_PREFIX)) event.respondWith(asset(request));
  else if (request.mode === 'navigate' && !url.pathname.startsWith(ADMIN_PREFIX)) {
    event.respondWith(page(request));
  }
});

/** A media file the preload kept, as the player asks for it; one it didn't, from the server. */
async function media(request: Request): Promise<Response> {
  const kept = await caches.open(MEDIA_CACHE).then((cache) => cache.match(request.url));
  return kept ? rangeResponse(kept, request.headers.get('range')) : fetch(request);
}

/** A build file: kept the first time it is fetched, and from then on read from here. */
async function asset(request: Request): Promise<Response> {
  const cache = await caches.open(APP_CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

/** The app's page: the server's, kept as it comes; the kept one when the server is slow to
 *  answer or can't be reached. A page that changed is a new build: the old build's files go. */
async function page(request: Request): Promise<Response> {
  const cache = await caches.open(APP_CACHE);
  const kept = await cache.match(PAGE_KEY);
  const fromServer = fetch(request).then(async (response) => {
    if (response.ok) await keepPage(cache, kept, response.clone());
    return response;
  });
  if (!kept) return fromServer;
  const slow = new Promise<Response>((resolve) =>
    setTimeout(() => resolve(kept.clone()), PAGE_WAIT_MS),
  );
  return Promise.race([fromServer, slow]).catch(() => kept.clone());
}

async function keepPage(cache: Cache, kept: Response | undefined, fresh: Response): Promise<void> {
  const text = await fresh.text();
  if (kept && (await kept.clone().text()) !== text) {
    const entries = await cache.keys();
    await Promise.all(
      entries
        .filter((entry) => new URL(entry.url).pathname.startsWith(ASSETS_PREFIX))
        .map((entry) => cache.delete(entry)),
    );
  }
  await cache.put(PAGE_KEY, new Response(text, { headers: fresh.headers }));
}
