import { useCallback, useEffect, useRef, useState } from 'react';
import { SignedOut } from '@/api';

/** Asks `load` now and every `everyMs` after, while the page is open — what the dashboard
 *  shows stays live. A new `load` (another range) asks at once, and what the last one gave is
 *  dropped meanwhile, never shown under the new one's labels. A signed-out answer goes to
 *  `onSignedOut`; any other failure keeps the last good value and says so. */
export function usePoll<T>(
  load: () => Promise<T>,
  everyMs: number,
  onSignedOut: () => void,
): { value: T | null; failed: boolean; reload: () => void } {
  const [value, setValue] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ load, onSignedOut });
  latest.current = { load, onSignedOut };

  const reload = useCallback(() => {
    latest.current
      .load()
      .then((loaded) => {
        setValue(loaded);
        setFailed(false);
      })
      .catch((error: unknown) => {
        if (error instanceof SignedOut) latest.current.onSignedOut();
        else setFailed(true);
      });
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` changing is the cue to ask again.
  useEffect(() => {
    setValue(null);
    reload();
    const timer = window.setInterval(reload, everyMs);
    return () => window.clearInterval(timer);
  }, [reload, everyMs, load]);

  return { value, failed, reload };
}
