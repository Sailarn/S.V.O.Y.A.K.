import { type ComponentType, lazy } from 'react';

const RELOADED_AT = 'svoyak.chunkReloadAt';
/** A reload this recent that still finds no part is not a deploy: the error stands. */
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

export interface LazyScreen<Props> {
  Screen: ComponentType<Props>;
  /** Starts loading it ahead of being opened. */
  preload: () => void;
}

/** A part of the app the first screen does not need, loaded when it is first opened or
 *  preloaded. A page still running the build before a deploy asks for a file the server no
 *  longer has: it reloads once onto the new build rather than fail. */
export function lazyScreen<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
): LazyScreen<Props> {
  let started: Promise<ComponentType<Props>> | null = null;
  // A failed load is forgotten, so the next one tries again.
  const fetchPart = () => {
    started ??= load().catch((error: unknown) => {
      started = null;
      throw error;
    });
    return started;
  };
  const open = () =>
    fetchPart().then(
      (component) => ({ default: component }),
      (error: unknown) => {
        if (reloadedJustNow() || !markReload()) throw error;
        window.location.reload();
        return new Promise<never>(() => undefined);
      },
    );
  return { Screen: lazy(open), preload: () => void fetchPart().catch(() => undefined) };
}
