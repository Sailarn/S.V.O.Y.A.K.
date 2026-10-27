const WORKER_URL = '/sw.js';

/** Puts the service worker (D-180) in charge of the app, in a built app only: in development
 *  Vite serves every file fresh, and a worker in between would only get in the way. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(WORKER_URL).catch(() => {
    // Without it the app loads from the server, as it always did.
  });
}
