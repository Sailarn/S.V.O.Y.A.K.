/** Storage that holds nothing: what a browser that refuses its own looks like to a reader. */
const NOTHING_KEPT: Pick<Storage, 'getItem'> = { getItem: () => null };

/** The device's own storage to read from — or, where even reaching it throws (site data
 *  blocked, a sandboxed frame) or there is no browser, one that holds nothing. Every reader
 *  then falls back to its defaults, and the app still plays. */
export function deviceStorage(): Pick<Storage, 'getItem'> {
  try {
    return typeof window === 'undefined' ? NOTHING_KEPT : window.localStorage;
  } catch {
    return NOTHING_KEPT;
  }
}
