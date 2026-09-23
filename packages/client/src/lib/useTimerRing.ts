import { type RefObject, useLayoutEffect } from 'react';
import { serverNow } from '@/net/connection';
import type { StageClock } from '@/screens/game/activeTimer';

/** Drives the answer clock's border ring by writing its own CSS custom properties
 *  straight to the element, every frame, via `requestAnimationFrame` — not a CSS
 *  `animation`. Two CSS-animation approaches were tried first and both proved unreliable
 *  in practice: a negative `animation-delay` to fast-forward into a clock already partway
 *  through, and then a `@keyframes` "from" value set to the correct starting percentage —
 *  both rely on the browser's own animation engine resolving a registered custom
 *  property's value at specific timeline moments, and that measurably did not hold up
 *  (D-56, and the wrong-verdict-handoff case that followed it). Recomputing from the real
 *  deadline on every frame instead needs none of that: there is no persistent animation
 *  state to ever fall out of sync with, on a phase switch, a re-arm, or a tab coming back
 *  from the background — `requestAnimationFrame` itself already pauses while hidden and
 *  simply resumes correctly, computing fresh values on its very next frame, no separate
 *  visibility handling needed. `--timer-color` only writes when it actually changes (the
 *  urgent flip), not every frame.
 *
 *  `deadline` is a server timestamp, so every comparison against it goes through
 *  `serverNow()` rather than the raw local clock (D-07) — otherwise the host's own ring and
 *  a player's, on two browsers with clocks that do not agree, would visibly disagree too.
 *  A clock the host has paused (`frozenAt`) is drawn once, greyed, where it stopped. */
export function useTimerRing(
  ref: RefObject<HTMLElement | null>,
  clock: StageClock,
  urgentMs: number,
): void {
  const { deadline, totalMs, frozenAt } = clock;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || deadline === null) return;

    let frame = 0;
    let lastColor: string | null = null;

    const tick = () => {
      const remainingMs = Math.max(0, deadline - (frozenAt ?? serverNow()));
      const pct = totalMs > 0 ? (remainingMs / totalMs) * 100 : 0;
      element.style.setProperty('--timer-pct', String(pct));

      const color =
        frozenAt !== null
          ? 'var(--text-muted)'
          : remainingMs <= urgentMs
            ? 'var(--red-400)'
            : 'var(--accent)';
      if (color !== lastColor) {
        element.style.setProperty('--timer-color', color);
        lastColor = color;
      }

      // A paused clock is drawn once and left standing.
      if (remainingMs > 0 && frozenAt === null) frame = requestAnimationFrame(tick);
    };

    tick();
    return () => cancelAnimationFrame(frame);
  }, [ref, deadline, totalMs, frozenAt, urgentMs]);
}
