import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { BuzzButton, type BuzzState } from '@/screens/game/BuzzButton';
import { buzzStateFor, racesForAnAnswerer } from '@/screens/game/buzzState';

/** The buzzer's states in which this seat may still pass: before the signal, armed, held
 *  by a false start, or watching another seat answer. */
const PASSABLE: ReadonlySet<BuzzState> = new Set(['locked', 'early', 'armed', 'penalty', 'lost']);

/** This seat's own buzzer for the open question — including the moment a false-start lock
 *  on it runs out (D-69), when it changes by itself, without anything new from the server. */
export function MyBuzzer({
  open,
  seat,
  paused,
  falseStart,
  onBuzz,
  onPass,
}: {
  open: OpenQuestion;
  seat: number;
  paused: boolean;
  /** The room's false-start rule: whether early presses count, and the whole lock, for
   *  drawing how much of it is left. */
  falseStart: { on: boolean; ms: number };
  onBuzz: () => void;
  onPass: () => void;
}) {
  const { t } = useTranslation();
  const lockUntil = open.falseStartUntil[seat] ?? null;
  // Re-renders when the lock runs out; the state itself is read from the clock right now.
  useServerTimeReached(lockUntil);
  const state = buzzStateFor(
    { ...open, paused, falseStart: falseStart.on, now: serverNow() },
    seat,
  );

  // «Пас» stands left of the buzzer while this seat may still race for the question —
  // never on a question with its own way in, nor for the seat holding the floor (D-82).
  const mayPass = racesForAnAnswerer(open.kind) && !open.reveal && PASSABLE.has(state) && !paused;

  return (
    // Pass and buzzer share the row 30/70; alone, the buzzer takes all of it.
    <div className="flex shrink-0 gap-2">
      {mayPass ? (
        <Button
          variant="secondary"
          size="lg"
          className="min-h-16 min-w-0 flex-3 basis-0 px-2"
          onClick={onPass}
        >
          {t('board.buzz.pass')}
        </Button>
      ) : null}
      <div className="min-w-0 flex-7 basis-0">
        <BuzzButton
          state={state}
          onPress={onBuzz}
          {...(state === 'penalty' && lockUntil !== null
            ? { lock: { until: lockUntil, totalMs: falseStart.ms } }
            : {})}
        />
      </div>
    </div>
  );
}
