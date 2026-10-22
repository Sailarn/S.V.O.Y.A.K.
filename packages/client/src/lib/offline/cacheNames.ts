/** What the service worker keeps on the device (D-180), shared by the worker and the page.
 *  A new name is a fresh start: the worker drops every cache it no longer names. */
export const APP_CACHE = 'svoyak-app-1';
export const MEDIA_CACHE = 'svoyak-media-1';
export const KEPT_CACHES: readonly string[] = [APP_CACHE, MEDIA_CACHE];

/** The key the app's page is kept under, whatever address it was opened at. */
export const PAGE_KEY = '/';

/** Vite's hashed build files: a changed file gets a new name, so a kept copy is good forever. */
export const ASSETS_PREFIX = '/assets/';

/** The admin app is served beside the game, and is not the worker's to keep. */
export const ADMIN_PREFIX = '/admin';

const MEDIA_PATH = /^\/api\/packs\/([0-9a-f]{64})\/media\//;

/** The pack a media address belongs to, or null for any other address. */
export function mediaPackOf(pathname: string): string | null {
  return MEDIA_PATH.exec(pathname)?.[1] ?? null;
}
