import { useEffect, useState } from 'react';
import { serverNow } from '@/net/connection';

/** Whole seconds until the server's clock reaches `until`, counting down on screen; held
 *  where it was at `heldAt` (a pause). Null for `null`. */
export function useSecondsLeft(until: number | null, heldAt: number | null): number | null {
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    if (until === null || heldAt !== null) return;
    setNow(serverNow());
    const timer = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(timer);
  }, [until, heldAt]);

  if (until === null) return null;
  return Math.max(0, Math.ceil((until - (heldAt ?? now)) / 1000));
}
