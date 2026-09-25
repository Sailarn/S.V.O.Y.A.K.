import { useRef } from 'react';
import { useTimerRing } from '@/lib/useTimerRing';
import type { StageClock } from '@/screens/game/activeTimer';

/** The picker's ring turns red for the last seconds, as the answer clock does. */
const PICK_URGENT_MS = 10_000;

/** The picker's clock (D-75), drawn round whatever box it sits in, the same way the answer
 *  clock is drawn round the stage: the picker's seat card, or — on a phone with the panel
 *  folded away, seats and all — the folded panel's own button. Its box must be `relative`
 *  and `rounded-md`. */
/** The seat answering right now, marked for the whole table in the timer's own yellow — a
 *  ring that stays full, since it measures nothing. Its box must be `relative` and
 *  `rounded-md`. */
export function AnsweringRing() {
  return (
    <div
      aria-hidden="true"
      className="sv-timer-ring pointer-events-none absolute inset-0 rounded-md"
    />
  );
}

export function PickRing({ clock }: { clock: StageClock }) {
  const ringRef = useRef<HTMLDivElement>(null);
  useTimerRing(ringRef, clock, PICK_URGENT_MS);
  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className="sv-timer-ring pointer-events-none absolute inset-0 rounded-md"
    />
  );
}
