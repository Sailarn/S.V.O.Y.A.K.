import type { OpenQuestion } from '@svoyak/protocol';

// The away rule (D-222), as plain arithmetic on the question's own clock: what happens to a
// seated player who is out of the game while a question waits on them.

/** When a gone player's pass falls due: halfway through the question's think time, and never
 *  before they have been gone the whole grace. Null while the buzzers have not opened yet, or
 *  while the think clock stands still short of halfway (another seat answering) — the next
 *  change to the room asks again. `thinkDeadline` already moves with every pause. */
export function passDueAt(
  open: Pick<OpenQuestion, 'thinkDeadline' | 'pausedAt'>,
  thinkMs: number,
  gone: { since: number; graceMs: number },
): number | null {
  if (open.thinkDeadline === null) return null;
  const halfway = open.thinkDeadline - thinkMs / 2;
  if (open.pausedAt !== null && open.pausedAt < halfway) return null;
  return Math.max(halfway, gone.since + gone.graceMs);
}

/** A player gone the whole grace is back before their pass: their buzzer is held for the
 *  false-start seconds from now, and marked as a return's lock (`backUntil`) for their screen
 *  to say so. A longer lock already running is kept. */
export function lockOnReturn(
  open: Pick<OpenQuestion, 'falseStartUntil' | 'backUntil'>,
  seat: number,
  lock: { ms: number; now: number },
): void {
  const until = lock.now + lock.ms;
  if ((open.falseStartUntil[seat] ?? 0) >= until) return;
  open.falseStartUntil[seat] = until;
  open.backUntil = { ...open.backUntil, [seat]: until };
}
