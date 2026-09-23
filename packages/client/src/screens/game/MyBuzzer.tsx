import type { OpenQuestion } from '@svoyak/protocol';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { BuzzButton } from '@/screens/game/BuzzButton';
import { buzzStateFor } from '@/screens/game/buzzState';

/** This seat's own buzzer for the open question — including the moment a false-start lock
 *  on it runs out (D-69), when it changes by itself, without anything new from the server. */
export function MyBuzzer({
  open,
  seat,
  paused,
  falseStartMs,
  onBuzz,
}: {
  open: OpenQuestion;
  seat: number;
  paused: boolean;
  /** The room's whole lock, for drawing how much of it is left. */
  falseStartMs: number;
  onBuzz: () => void;
}) {
  const lockUntil = open.falseStartUntil[seat] ?? null;
  // Re-renders when the lock runs out; the state itself is read from the clock right now.
  useServerTimeReached(lockUntil);
  const state = buzzStateFor({ ...open, paused, now: serverNow() }, seat);

  return (
    <BuzzButton
      state={state}
      onPress={onBuzz}
      {...(state === 'penalty' && lockUntil !== null
        ? { lock: { until: lockUntil, totalMs: falseStartMs } }
        : {})}
    />
  );
}
