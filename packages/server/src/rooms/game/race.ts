import { type OpenQuestion, stepsRemain } from '@svoyak/protocol';
import { type QuestionKind, SECRET_KINDS } from '@svoyak/siq';
import { holdPlayback } from './playback.ts';
import { type GameRecord, liveQuestion } from './record.ts';

/** Kinds that never race for an answerer at all — `secret` and `stake` hand the floor to
 *  one seat directly, `forAll` and `stakeAll` give it to everyone at once. `armBuzzers`
 *  refuses all four; each has its own way in instead (`chooseAnswerer`, `placeBid`/
 *  `passBid`, `setStake`, or simply being picked). */
const NO_RACE_KINDS: ReadonlySet<QuestionKind> = new Set([
  ...SECRET_KINDS,
  'noRisk',
  'stake',
  'forAll',
  'stakeAll',
]);

/** Arms the buzzers for the open question — the host's explicit "go" (D-30: nothing
 *  advances until the host says so). Refuses when there is no open question, it is already
 *  decided, the buzzers are already armed, or the question's own kind never races for an
 *  answerer at all (`NO_RACE_KINDS`). The first arm starts `thinkDeadline`, the table's own
 *  clock for buzzing in; a later re-arm (after a wrong answer, or nobody buzzing in time)
 *  pushes it forward by exactly how long the buzzers sat closed (`pausedAt`) — that clock is
 *  paused for the whole gap, not still running against a table nobody could act on (D-54). */
export function armBuzzers(game: GameRecord, thinkSeconds: number, now = Date.now()): boolean {
  const open = liveQuestion(game);
  if (!open || NO_RACE_KINDS.has(open.kind)) return false;
  // The buzzers come after the last step of the content (D-80).
  if (open.race !== null || stepsRemain(open)) return false;

  if (open.thinkDeadline === null) {
    open.thinkDeadline = now + thinkSeconds * 1000;
  } else if (open.pausedAt !== null) {
    open.thinkDeadline += now - open.pausedAt;
  }
  open.pausedAt = null;
  open.race = { openedAt: now, winnerSeat: null };
  delete open.presses;
  return true;
}

/** A press that arrived before the buzzers opened: when the room plays with false starts,
 *  it locks that seat's button for `seconds` (D-69) — held for a moment, never shut out of
 *  the question — after which it may press again. A press while its lock is still running
 *  does not stretch it, and one during a question that never races (`NO_RACE_KINDS`) has
 *  no buzzer to jump the gun on, so it locks nothing. Returns whether it changed anything,
 *  so the caller only broadcasts when it did. */
export function lockFalseStart(
  game: GameRecord,
  press: { seat: number; seconds: number; now: number },
): boolean {
  const open = liveQuestion(game);
  if (!open || NO_RACE_KINDS.has(open.kind) || open.race !== null) return false;
  if (isFalseStartLocked(open, press.seat, press.now)) return false;

  open.falseStartUntil[press.seat] = press.now + press.seconds * 1000;
  return true;
}

/** Whether a seat's button is still locked by a false start at this moment. */
export function isFalseStartLocked(open: OpenQuestion, seat: number, now: number): boolean {
  return (open.falseStartUntil[seat] ?? 0) > now;
}

/** Whether a seat is out of this question's race: shut out by a wrong answer, passed, or
 *  passed for being away while it is (D-201). */
export function isOut(open: OpenQuestion, seat: number): boolean {
  return (
    open.lockedOut.includes(seat) ||
    open.passed.includes(seat) ||
    (open.awayPassed ?? []).includes(seat)
  );
}

type PassOutcome = 'passed' | 'nobodyLeft' | null;

/** Whether a pass just now leaves nobody to try the question: every seated player out, and
 *  nobody holding the floor. */
function afterPass(open: OpenQuestion, seatedSeats: number[]): PassOutcome {
  const nobodyLeft =
    seatedSeats.every((other) => isOut(open, other)) && open.race?.winnerSeat == null;
  return nobodyLeft ? 'nobodyLeft' : 'passed';
}

/** A seated player passes on the open question (D-82): they will not buzz on it. Says
 *  whether that leaves nobody to try it, for the caller to end it with nobody scoring.
 *  Refuses on a question that never races (the kinds with their own way in), for a seat
 *  already out, and for the seat holding the floor, which answers instead. */
export function passQuestion(game: GameRecord, seat: number, seatedSeats: number[]): PassOutcome {
  const open = liveQuestion(game);
  if (!open || !mayPass(open, seat)) return null;
  open.passed.push(seat);
  return afterPass(open, seatedSeats);
}

/** A seated player away from the game passes for now (D-201): the table no longer waits on
 *  them, but `backFromAway` lifts it. The same refusals and outcome as `passQuestion`. */
export function passForAway(game: GameRecord, seat: number, seatedSeats: number[]): PassOutcome {
  const open = liveQuestion(game);
  if (!open || !mayPass(open, seat)) return null;
  open.awayPassed = [...(open.awayPassed ?? []), seat];
  return afterPass(open, seatedSeats);
}

/** A player passed for being away is back while the question is still open (D-201): the pass
 *  is lifted, and their button held for `lockMs` as a false start holds it — coming back
 *  to buzz gains nothing over staying. Says whether there was a pass to lift. */
export function backFromAway(
  open: OpenQuestion,
  seat: number,
  lock: { ms: number; now: number },
): boolean {
  if (!(open.awayPassed ?? []).includes(seat)) return false;
  open.awayPassed = (open.awayPassed ?? []).filter((other) => other !== seat);
  open.falseStartUntil[seat] = lock.now + lock.ms;
  return true;
}

/** Whether a seat may still pass on this question: one that races for its answerer, the seat
 *  not out already and not holding the floor. */
export function mayPass(open: OpenQuestion, seat: number): boolean {
  if (NO_RACE_KINDS.has(open.kind)) return false;
  if (isOut(open, seat)) return false;
  return open.race?.winnerSeat !== seat;
}

/** Where a buzz's own claimed timestamp lands once it cannot be trusted outright: never
 *  before the buzzers opened, never after the server received it. This is the plausibility
 *  clamp D-07 calls for, not the fairness window itself (Q-06, still open). */
export function clampBuzz(openedAt: number, claimedAt: number, receivedAt: number): number {
  return Math.min(Math.max(claimedAt, openedAt), receivedAt);
}

/** The buzzes that may still win: nobody wrong already, nobody who passed. */
function eligible(open: OpenQuestion, buzzes: Map<number, number>): [number, number][] {
  return [...buzzes].filter(([seat]) => !isOut(open, seat));
}

/** SIGame's other way to settle a race (`RandomWithinInterval`, D-152): everyone eligible
 *  who pressed inside the window has the same chance. Hands back the collected buzzes
 *  narrowed to the one drawn, for `resolveRace` to settle as usual — none, when nobody
 *  eligible pressed. */
export function drawOneBuzz(
  game: GameRecord,
  buzzes: Map<number, number>,
  random: () => number = Math.random,
): Map<number, number> {
  const open = liveQuestion(game);
  const candidates = open ? eligible(open, buzzes) : [];
  const drawn = candidates[Math.floor(random() * candidates.length)];
  return new Map(drawn ? [drawn] : []);
}

/** Picks the earliest of the collected buzzes once the collection window has closed,
 *  ignoring anyone locked out in the meantime. Either way, the table's own `thinkDeadline`
 *  pauses right here (D-54) — nobody is left waiting for a *new* buzz, whether because
 *  someone just won this one or because the window closed on nobody. A race with no
 *  eligible buzz resets to unarmed rather than sitting decided-with-nobody — the host
 *  simply arms it again for whoever is left. A winner gets their own fresh `answerDeadline`
 *  (`answerSeconds`), the same length whoever they are and however much of `thinkDeadline`
 *  they had left when they buzzed. A question decided while the window was open (the host
 *  gave up on it) gives the floor to nobody. */
export function resolveRace(
  game: GameRecord,
  buzzes: Map<number, number>,
  answerSeconds: number,
  now = Date.now(),
): number | null {
  const open = liveQuestion(game);
  if (!open?.race) return null;

  let winner: number | null = null;
  let earliest = Number.POSITIVE_INFINITY;
  for (const [seat, at] of eligible(open, buzzes)) {
    if (at < earliest) {
      earliest = at;
      winner = seat;
    }
  }

  open.pausedAt = now;
  if (winner === null) {
    open.race = null;
  } else {
    open.race = { ...open.race, winnerSeat: winner };
    open.answerDeadline = now + answerSeconds * 1000;
    // The clip stops for everyone while the winner answers (D-67, D-88).
    holdPlayback(open.playback, now);
    if (open.background) holdPlayback(open.background.playback, now);
  }
  return winner;
}
