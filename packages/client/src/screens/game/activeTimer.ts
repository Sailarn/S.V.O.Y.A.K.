import { type GameRules, type GameView, PICK_SECONDS, questionClocks } from '@svoyak/protocol';
import { racesForAnAnswerer } from '@/screens/game/buzzState';

/** One clock for the stage's ring: when it runs out, how long its whole window is, and —
 *  while the host has the game paused — the moment it stands still at. */
export interface StageClock {
  deadline: number | null;
  totalMs: number;
  frozenAt: number | null;
}

const NO_CLOCK: StageClock = { deadline: null, totalMs: 0, frozenAt: null };

/** Which of the table's two clocks (D-54) the stage's own ring should show right now, and
 *  that clock's own full window. Whoever currently holds the floor has their own personal
 *  `answerDeadline` — a fresh `answerSeconds` every time, so its window is always that same
 *  fixed length. Nobody holding it yet means the table's shared `thinkDeadline` is the one
 *  running instead, its own window always the room's own fixed `thinkSeconds` — never the
 *  length of the current armed stretch, which a re-arm after a pause can have pushed
 *  shorter than the original window: dividing by the stretch's own length would treat every
 *  re-arm as a fresh 100%, sweeping the ring from full down to the real position instead of
 *  simply resuming there. Neither clock shows once the question is decided, or before it
 *  has ever been armed at all. A paused game stands its clock still where the pause found
 *  it. */
export function activeTimer(
  game: Pick<GameView, 'open' | 'pausedSince'> | null | undefined,
  rules: GameRules,
): StageClock {
  const open = game?.open;
  const frozenAt = game?.pausedSince ?? null;
  if (!open || open.reveal) return NO_CLOCK;
  // A question may set its own answer time (D-80); the buzzer winner's stays the room's.
  const clocks = questionClocks(open, rules);
  // Everyone writing at once: the same answer clock, for the whole table (D-72).
  if (open.allAnswer && open.answerDeadline !== null) {
    return { deadline: open.answerDeadline, totalMs: clocks.answerSeconds * 1000, frozenAt };
  }
  if (open.race?.winnerSeat != null) {
    const seconds = racesForAnAnswerer(open.kind) ? clocks.winnerSeconds : clocks.answerSeconds;
    return { deadline: open.answerDeadline, totalMs: seconds * 1000, frozenAt };
  }
  if (open.race && open.thinkDeadline !== null) {
    return { deadline: open.thinkDeadline, totalMs: clocks.thinkSeconds * 1000, frozenAt };
  }
  return NO_CLOCK;
}

/** The picker's own clock (D-75), drawn round their seat while the board waits on them:
 *  none the rest of the time. A paused game stands it still. */
export function pickTimer(
  game: Pick<GameView, 'pickDeadline' | 'pausedSince'> | null | undefined,
): StageClock {
  if (game?.pickDeadline == null) return NO_CLOCK;
  return {
    deadline: game.pickDeadline,
    totalMs: PICK_SECONDS * 1000,
    frozenAt: game.pausedSince ?? null,
  };
}
