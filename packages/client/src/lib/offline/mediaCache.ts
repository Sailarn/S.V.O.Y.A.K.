import { MEDIA_CACHE, mediaPackOf } from '@/lib/offline/cacheNames';
import { acceptedOnly } from '@/net/serverRefusal';

/** The device's kept media (D-180), or null where it can't be used: no Cache API (an insecure
 *  address, an old browser), or no service worker in charge of the page to play from it. */
async function keptMedia(): Promise<Cache | null> {
  if (typeof caches === 'undefined' || !navigator.serviceWorker?.controller) return null;
  try {
    return await caches.open(MEDIA_CACHE);
  } catch {
    return null;
  }
}

/** Whether the file was cut off half-way, rather than refused by a full device. */
function isNetworkDrop(error: unknown): boolean {
  return error instanceof TypeError || (error as Error).name === 'NetworkError';
}

/** Keeps a media file on the device for its question to play from; true once it is kept,
 *  false when this device can't keep it — the caller warms the browser's own cache instead. */
export async function keepMedia(url: string, signal: AbortSignal): Promise<boolean> {
  const cache = await keptMedia();
  if (!cache) return false;
  if (await cache.match(url)) return true;
  // A refusal or a missing file is a file not loaded, as much as a dropped connection is.
  const response = acceptedOnly(await fetch(url, { signal }));
  try {
    await cache.put(url, response);
    return true;
  } catch (error) {
    if (signal.aborted || isNetworkDrop(error)) throw error;
    // The device is full: the file still loads the ordinary way when its question opens.
    return false;
  }
}

/** Every kept file of another pack goes: a device keeps one game's media at a time. */
export async function forgetOtherPacks(packId: string): Promise<void> {
  const cache = await keptMedia();
  if (!cache) return;
  const entries = await cache.keys();
  await Promise.all(
    entries
      .filter((entry) => mediaPackOf(new URL(entry.url).pathname) !== packId)
      .map((entry) => cache.delete(entry)),
  );
}
