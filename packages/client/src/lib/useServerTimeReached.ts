import { useEffect, useState } from 'react';
import { serverNow } from '@/net/connection';

/** Whether the server's clock has reached `at` yet, re-rendering the moment it does —
 *  for anything on screen that changes at a known server time. False for `null`. */
export function useServerTimeReached(at: number | null): boolean {
  const [reached, setReached] = useState(() => at !== null && serverNow() >= at);

  useEffect(() => {
    if (at === null) {
      setReached(false);
      return;
    }
    const waitMs = at - serverNow();
    setReached(waitMs <= 0);
    if (waitMs <= 0) return;
    const timer = setTimeout(() => setReached(true), waitMs);
    return () => clearTimeout(timer);
  }, [at]);

  return reached;
}
