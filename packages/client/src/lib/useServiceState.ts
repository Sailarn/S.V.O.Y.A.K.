import { SERVICE_PATH, ServiceMode, type ServiceState } from '@svoyak/protocol';
import { useEffect, useState } from 'react';

/** How often a screen asks whether the server takes games (D-169). */
const CHECK_EVERY_MS = 30_000;
const OPEN: ServiceState = { mode: ServiceMode.open, by: null, since: null };

/** Whether the server takes games right now, asked on mount and every half minute. A server
 *  that can't be asked reads as open: the connection's own notice says it is unreachable. */
export function useServiceState(): ServiceState {
  const [state, setState] = useState<ServiceState>(OPEN);
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const response = await fetch(SERVICE_PATH);
        if (response.ok && !cancelled) setState((await response.json()) as ServiceState);
      } catch {
        // Unreachable: left as it was.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);
  return state;
}
