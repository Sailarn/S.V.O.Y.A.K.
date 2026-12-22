import { useEffect, useState } from 'react';
import { serverNow } from '@/net/connection';

/** Calls `onReached` once the clock `now` reads `at` or later, and hands back a cancel. A
 *  timer can fire a little before its time by that clock (a browser rounds timers, and the
 *  server clock's offset moves when it is synced again): then it waits again, rather than
 *  leaving the caller on the moment before. */
export function whenServerTimeReached(
  at: number,
  onReached: () => void,
  now: () => number = serverNow,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    const waitMs = at - now();
    if (waitMs <= 0) onReached();
    else timer = setTimeout(check, waitMs);
  };
  check();
  return () => clearTimeout(timer);
}

/** Whether the server's clock has reached `at` yet, re-rendering the moment it does —
 *  for anything on screen that changes at a known server time. False for `null`. */
export function useServerTimeReached(at: number | null): boolean {
  const [reached, setReached] = useState(() => at !== null && serverNow() >= at);

  useEffect(() => {
    setReached(at !== null && serverNow() >= at);
    if (at === null) return;
    return whenServerTimeReached(at, () => setReached(true));
  }, [at]);

  return reached;
}
