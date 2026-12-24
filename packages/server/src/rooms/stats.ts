import type { GameStats, RoundStats, SeatTally, VerdictOutcome } from '@svoyak/protocol';
import type { RoomRecord } from './room.ts';

/** What a verdict adds to the statistics (D-92). */
export interface CountedVerdict {
  round: number;
  seat: number;
  /** `module`: points from a module cell (D-225) — counted as won or lost, never as an
   *  answer right or wrong. */
  outcome: VerdictOutcome | 'module';
  delta: number;
}

/** The room's statistics — none for a room saved before it kept any. */
function statsOf(room: RoomRecord): GameStats {
  room.stats ??= {};
  return room.stats;
}

function roundOf(room: RoomRecord, round: number): RoundStats {
  const stats = statsOf(room);
  stats[round] ??= { tallies: {}, scoresAfter: null };
  return stats[round];
}

/** Adds a verdict to its round's tally, or (`sign` −1) takes it back out. A pass counts for
 *  nothing: nobody answered. */
function tally(room: RoomRecord, verdict: CountedVerdict, sign: 1 | -1): void {
  if (verdict.outcome === 'pass') return;
  const { tallies } = roundOf(room, verdict.round);
  const seat: SeatTally = tallies[verdict.seat] ?? { right: 0, wrong: 0, won: 0, lost: 0 };
  if (verdict.outcome === 'right') seat.right += sign;
  else if (verdict.outcome === 'wrong') seat.wrong += sign;
  if (verdict.delta > 0) seat.won += sign * verdict.delta;
  else seat.lost -= sign * verdict.delta;
  tallies[verdict.seat] = seat;
}

export function countVerdict(room: RoomRecord, verdict: CountedVerdict): void {
  tally(room, verdict, 1);
}

/** Moves a seat's score by `delta` in every round over since `round`, as kept for the score's
 *  course through the game. */
export function shiftScoresAfter(
  room: RoomRecord,
  { round, seat, delta }: Pick<CountedVerdict, 'round' | 'seat' | 'delta'>,
): void {
  for (const [ended, entry] of Object.entries(statsOf(room))) {
    if (Number(ended) < round || !entry.scoresAfter) continue;
    entry.scoresAfter[seat] = (entry.scoresAfter[seat] ?? 0) + delta;
  }
}

/** A verdict the host changed (D-87): the old one comes out of the tally, the new one goes
 *  in, and every score kept for a round over since then moves by the difference. */
export function recountVerdict(
  room: RoomRecord,
  change: { from: CountedVerdict; to: CountedVerdict },
): void {
  tally(room, change.from, -1);
  tally(room, change.to, 1);
  shiftScoresAfter(room, { ...change.to, delta: change.to.delta - change.from.delta });
}

/** Keeps every seat's score as it stood when the round was over — or left for another
 *  round — for the score's course through the game. */
export function closeRoundStats(room: RoomRecord, round: number): void {
  roundOf(room, round).scoresAfter = { ...room.scores };
}
