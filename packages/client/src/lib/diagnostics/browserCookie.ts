import { BROWSER_COOKIE } from '@svoyak/protocol';

/** A year: the name outlives a game night, so the same phone is the same phone next time. */
const KEPT_SECONDS = 365 * 24 * 60 * 60;

/** Gives this browser a short random name in a cookie, unless it has one already (D-137):
 *  the server's diagnostics log then names who asked for each media file. A browser that
 *  refuses cookies simply goes unnamed. */
export function nameThisBrowser(cookies: Pick<Document, 'cookie'>): void {
  try {
    if (cookies.cookie.split('; ').some((pair) => pair.startsWith(`${BROWSER_COOKIE}=`))) return;
    const name = crypto.randomUUID().replaceAll('-', '').slice(0, 8);
    cookies.cookie = `${BROWSER_COOKIE}=${name}; path=/; max-age=${KEPT_SECONDS}; SameSite=Lax`;
  } catch {
    // No cookies here: the log just can't tell this browser apart.
  }
}
