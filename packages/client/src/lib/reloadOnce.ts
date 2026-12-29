const RELOADED_AT = 'svoyak.chunkReloadAt';
/** A reload this recent that did not help is not a deploy: the error stands. */
const RELOAD_WINDOW_MS = 10_000;

function reloadedJustNow(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < RELOAD_WINDOW_MS;
  } catch {
    return true;
  }
}

/** Whether the reload could be marked; without storage there is no guard against a loop. */
function markReload(): boolean {
  try {
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** Reloads the page for a part of the app that would not load: a page still running the build
 *  before a deploy asks for a file the server no longer has, and the reload lands it on the
 *  new build. Once, never in a loop; says whether it is reloading. */
export function reloadOnce(): boolean {
  if (reloadedJustNow() || !markReload()) return false;
  window.location.reload();
  return true;
}
