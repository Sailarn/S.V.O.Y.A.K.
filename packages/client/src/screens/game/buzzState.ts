import type { OpenQuestion } from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';
import type { BuzzState } from '@/screens/game/BuzzButton';

/** Kinds where a buzzer race decides who gets the floor — every cat in the bag, `noRisk` (the picker's own, D-81), `stake`,
 *  `forAll` and `stakeAll` all reach it some other way (a hand-over, an auction, or simply everyone at
 *  once), so nobody there ever had a race to lose and no seat but a `secret`/`stake` winner
 *  sees a buzzer of its own at all. */
export function racesForAnAnswerer(kind: OpenQuestion['kind']): boolean {
  if (SECRET_KINDS.includes(kind)) return false;
  return kind !== 'noRisk' && kind !== 'stake' && kind !== 'forAll' && kind !== 'stakeAll';
}

/** How long a press is shown before the server's verdict: long past any real round trip,
 *  and then the button is given back — a press lost on the way must not leave it dead. */
export const PRESS_SHOWN_MS = 2_000;

/** What a seated player's own buzzer shows, from the pieces the server already sends. A
 *  wrong answer (pressed, answered, judged) shuts a seat out of the rest of the question; a
 *  false start (pressed before the buzzers opened) only locks its button for a moment
 *  (D-69) — `now` decides whether that lock still runs. Winning the race and being judged
 *  correct are not the same moment either — `thinking` covers the gap between them. A
 *  question the host gave up on while the buzzers sat armed is decided, and a paused game
 *  waits for the host, so in neither case does a buzzer invite a press. Before the signal,
 *  a room that plays with false starts leaves the button pressable (`early`) — that press is
 *  the false start. */
export function buzzStateFor(
  question: Pick<
    OpenQuestion,
    'race' | 'lockedOut' | 'passed' | 'awayPassed' | 'falseStartUntil' | 'backUntil' | 'reveal'
  > & {
    /** The server's clock right now, to tell a running false-start lock from a spent one. */
    now: number;
    /** The host has the game paused: nothing may be pressed, whatever else is true. */
    paused?: boolean;
    /** The room plays with false starts: pressing before the signal is allowed, and is
     *  exactly what earns the lock (D-69). */
    falseStart?: boolean;
    /** When this phone pressed, on the server's clock: shown at once as `pressed` until the
     *  server's verdict, which takes a round trip and the collection window. */
    pressedAt?: number | null;
    /** This phone's connection is open: a press now would reach the server. */
    online?: boolean;
  },
  seat: number,
): BuzzState {
  const { race, lockedOut, passed, awayPassed = [], falseStartUntil, reveal, now } = question;
  const { paused = false, falseStart = false, pressedAt = null, online = true } = question;
  if (lockedOut.includes(seat)) return 'wrong';
  if (passed.includes(seat)) return 'passed';
  if (awayPassed.includes(seat)) return 'away';
  if (race?.winnerSeat != null) {
    if (race.winnerSeat !== seat) return 'lost';
    return reveal ? 'won' : 'thinking';
  }
  const lockUntil = falseStartUntil[seat] ?? 0;
  // Coming back after being away holds the button as a false start does (D-222); only the
  // words differ.
  if (lockUntil > now) return question.backUntil?.[seat] === lockUntil ? 'back' : 'penalty';
  if (reveal || paused) return 'locked';
  // A press now would be dropped on the way: the button says it is waiting for the line.
  if (!online) return 'connecting';
  const pressable = race ? 'armed' : falseStart ? 'early' : 'locked';
  const justPressed = pressedAt !== null && now - pressedAt < PRESS_SHOWN_MS;
  // An early press is no press of the open button: its outline waits for the lock instead.
  return pressable === 'armed' && justPressed ? 'pressed' : pressable;
}
