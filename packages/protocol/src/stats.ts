/** One seat's play in one round (D-92) — SIGame's own four numbers: answers judged right and
 *  wrong, and the points they won and lost. A host's correction of a score is not play and
 *  is not counted here; it still shows in the score itself. */
export interface SeatTally {
  right: number;
  wrong: number;
  won: number;
  lost: number;
}

/** One round's statistics (D-92): each seat's tally, and each seat's score once the round
 *  was over — null while it is still being played. */
export interface RoundStats {
  tallies: Record<number, SeatTally>;
  scoresAfter: Record<number, number> | null;
}

/** The game's statistics, by round index. A round nobody has played has no entry. */
export type GameStats = Record<number, RoundStats>;

export const EMPTY_TALLY: Readonly<SeatTally> = { right: 0, wrong: 0, won: 0, lost: 0 };

/** A seat's tally in one round — all zeros when it did nothing there. */
export function tallyIn(stats: GameStats, round: number, seat: number): SeatTally {
  return stats[round]?.tallies[seat] ?? EMPTY_TALLY;
}

/** A seat's tally over the whole game, every round added up. */
export function totalTally(stats: GameStats, seat: number): SeatTally {
  return Object.values(stats).reduce<SeatTally>((total, round) => {
    const tally = round.tallies[seat] ?? EMPTY_TALLY;
    return {
      right: total.right + tally.right,
      wrong: total.wrong + tally.wrong,
      won: total.won + tally.won,
      lost: total.lost + tally.lost,
    };
  }, EMPTY_TALLY);
}

/** One step of a seat's score through the game: where it stood after a round, and how far
 *  it moved since the round before. */
export interface ScoreStep {
  round: number;
  score: number;
  change: number;
}

/** The rounds that are over, in the pack's order, each with the scores it ended on. */
function finished(stats: GameStats): { round: number; after: Record<number, number> }[] {
  return Object.entries(stats)
    .map(([round, entry]) => ({ round: Number(round), after: entry.scoresAfter }))
    .filter((entry): entry is { round: number; after: Record<number, number> } => !!entry.after)
    .sort((left, right) => left.round - right.round);
}

/** The rounds that are over, by index, in the pack's order. */
export function finishedRounds(stats: GameStats): number[] {
  return finished(stats).map((entry) => entry.round);
}

/** How a seat's score moved round by round (D-92), over the rounds that are over, in the
 *  pack's order. The first round's change is from zero. */
export function scoreDynamics(stats: GameStats, seat: number): ScoreStep[] {
  let previous = 0;
  return finished(stats).map(({ round, after }) => {
    const score = after[seat] ?? 0;
    const step = { round, score, change: score - previous };
    previous = score;
    return step;
  });
}
