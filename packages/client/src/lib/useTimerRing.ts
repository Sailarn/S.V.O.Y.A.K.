import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import { serverNow } from '@/net/connection';

/** The ring's own CSS variables — `sv-timer-ring` in `index.css` turns these into a
 *  conic-gradient border and, via `animation-delay`, a smooth sweep with no JS ticking
 *  it forward frame by frame. */
export interface TimerRingStyle extends CSSProperties {
  '--timer-duration': string;
  '--timer-delay': string;
  '--timer-color': string;
}

/** Drives the answer clock's border ring. The sweep itself is a CSS animation — a negative
 *  `animation-delay` starts it already part-way through, so the browser's compositor moves
 *  it every frame instead of a `setInterval` nudging a percentage a few times a second,
 *  which reads as jerky rather than smooth. Only the urgent-color flip needs JS at all, and
 *  only once, at the moment it happens, rather than polled.
 *
 *  `deadline` is a server timestamp, so every comparison against it goes through
 *  `serverNow()` rather than the raw local clock (D-07) — otherwise the host's own ring and
 *  a player's, on two browsers with clocks that do not agree, would visibly disagree too. */
export function useTimerRing(
  deadline: number | null,
  totalMs: number,
  urgentMs: number,
): TimerRingStyle | null {
  const [urgent, setUrgent] = useState(false);

  useEffect(() => {
    if (deadline === null) {
      setUrgent(false);
      return;
    }
    const msUntilUrgent = deadline - urgentMs - serverNow();
    if (msUntilUrgent <= 0) {
      setUrgent(true);
      return;
    }
    setUrgent(false);
    const timeout = setTimeout(() => setUrgent(true), msUntilUrgent);
    return () => clearTimeout(timeout);
  }, [deadline, urgentMs]);

  // Only recomputed when the deadline itself changes — a fresh snapshot of "how far in"
  // the clock already is, frozen at that moment rather than redrawn on every unrelated
  // re-render (a chat message, a seat readying up), which would otherwise yank the sweep
  // to a new position each time.
  const elapsedMs = useMemo(
    () => (deadline === null ? 0 : totalMs - Math.max(0, deadline - serverNow())),
    [deadline, totalMs],
  );

  if (deadline === null) return null;

  return {
    '--timer-duration': `${totalMs}ms`,
    '--timer-delay': `-${elapsedMs}ms`,
    '--timer-color': urgent ? 'var(--red-400)' : 'var(--accent)',
  };
}
