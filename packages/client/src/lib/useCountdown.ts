import { useEffect, useState } from 'react';

export interface Countdown {
  /** Never negative — the display floors at zero rather than counting through it. */
  secondsLeft: number;
  /** How much of the time is left, 0–100, for a ring or a bar to shrink by. */
  pct: number;
}

/** A plain countdown to a server-given deadline — informational only, the same as the
 *  design calls for until the host's own pause/add-time controls exist (Stage 4). Ticks
 *  on this browser's own clock; a few hundred milliseconds of drift against the server or
 *  another viewer does not matter for something nobody is judged by automatically. */
export function useCountdown(deadline: number | null, totalMs: number): Countdown | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === null) return;
    const interval = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(interval);
  }, [deadline]);

  if (deadline === null) return null;

  const remainingMs = Math.max(0, deadline - now);
  return {
    secondsLeft: Math.ceil(remainingMs / 1000),
    pct: totalMs > 0 ? (remainingMs / totalMs) * 100 : 0,
  };
}
