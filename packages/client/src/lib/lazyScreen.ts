import { type ComponentType, lazy } from 'react';
import { reloadOnce } from '@/lib/reloadOnce';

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
        if (!reloadOnce()) throw error;
        return new Promise<never>(() => undefined);
      },
    );
  return { Screen: lazy(open), preload: () => void fetchPart().catch(() => undefined) };
}
