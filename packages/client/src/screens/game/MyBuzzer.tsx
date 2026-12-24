import type { OpenQuestion } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { noteForLog } from '@/lib/diagnostics/screenNotes';
import { viewStamp } from '@/lib/diagnostics/viewStamp';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { BuzzButton, type BuzzState } from '@/screens/game/BuzzButton';
import { buzzStateFor, PRESS_SHOWN_MS, racesForAnAnswerer } from '@/screens/game/buzzState';
import { useConnection } from '@/state/connection';

/** The buzzer's states in which this seat may still pass: before the signal, armed, held
 *  by a false start, or watching another seat answer. */
const PASSABLE: ReadonlySet<BuzzState> = new Set([
  'locked',
  'early',
  'armed',
  'penalty',
  'back',
  'lost',
]);

/** The states that hold the button for a moment, with a cover counting it down. */
const HELD: ReadonlySet<BuzzState> = new Set(['penalty', 'back']);

/** This seat's own buzzer for the open question — including the moment a false-start lock
 *  on it runs out (D-69), when it changes by itself, without anything new from the server. */
export function MyBuzzer({
  open,
  seat,
  pausedSince,
  falseStart,
  onBuzz,
  onPass,
}: {
  open: OpenQuestion;
  seat: number;
  /** When the host paused the game: a running lock stands still with it. */
  pausedSince: number | null;
  /** The room's false-start rule: whether early presses count, and the whole lock, for
   *  drawing how much of it is left. */
  falseStart: { on: boolean; ms: number };
  onBuzz: () => void;
  onPass: () => void;
}) {
  const { t } = useTranslation();
  const paused = pausedSince !== null;
  const lockUntil = open.falseStartUntil[seat] ?? null;
  const online = useConnection((connection) => connection.status === 'online');
  // Re-renders when the lock runs out; the state itself is read from the clock right now.
  useServerTimeReached(paused ? null : lockUntil);
  // This phone's own press, shown at once — remembered for this question's race only.
  const race = `${open.themeIndex}:${open.questionIndex}:${open.race?.openedAt ?? 'early'}`;
  const [press, setPress] = useState<{ race: string; at: number } | null>(null);
  const pressedAt = press?.race === race ? press.at : null;
  useServerTimeReached(pressedAt === null ? null : pressedAt + PRESS_SHOWN_MS);
  const state = buzzStateFor(
    {
      ...open,
      paused,
      falseStart: falseStart.on,
      now: pausedSince ?? serverNow(),
      pressedAt,
      online,
    },
    seat,
  );
  const buzz = () => {
    setPress({ race, at: serverNow() });
    onBuzz();
  };

  // «Пас» stands left of the buzzer on any question this seat races for — never on one with
  // its own way in (D-82). Its place stays while the question is open, greyed out whenever
  // passing isn't possible (holding the floor, already out, a pause), so the buzzer beside
  // it never changes width.
  const passRow = racesForAnAnswerer(open.kind);
  const mayPass = passRow && !open.reveal && PASSABLE.has(state) && !paused;
  // Every press goes in the log with what the button showed, taken or not (D-223): a button
  // that "did nothing" is the first thing asked about.
  const noteAttempt = (button: 'buzz' | 'pass') =>
    noteForLog('press', { button, state, mayPass, ...viewStamp() });

  return (
    // Pass and buzzer share the row 30/70; alone, the buzzer takes all of it.
    <div className="flex h-16 shrink-0 gap-2">
      {passRow ? (
        // A disabled button hears no click, so the press is caught on the way down to it.
        <span
          className="flex min-w-0 flex-3 basis-0"
          onPointerDownCapture={() => noteAttempt('pass')}
        >
          <Button
            variant="danger"
            size="lg"
            shortcut="pass"
            disabled={!mayPass}
            className="h-16 min-w-0 flex-1 whitespace-nowrap px-2"
            onClick={onPass}
          >
            {t('board.buzz.pass')}
          </Button>
        </span>
      ) : null}
      <div className="min-w-0 flex-7 basis-0">
        <BuzzButton
          state={state}
          onPress={buzz}
          onAttempt={() => noteAttempt('buzz')}
          {...(HELD.has(state) && lockUntil !== null
            ? {
                lock: {
                  until: lockUntil,
                  totalMs: falseStart.ms,
                  frozenAt: pausedSince,
                  open: open.race !== null,
                },
              }
            : {})}
        />
      </div>
    </div>
  );
}
