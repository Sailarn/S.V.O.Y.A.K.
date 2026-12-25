import { passWhoCannotOutbid, placeBid, putStake } from './handover.ts';
import { type GameRecord, liveQuestion } from './record.ts';

// A stake or a bid with only one amount to choose is made for the player, as in SIGame
// (D-241): the table never waits for somebody to press the only button they have.

/** Makes an auction's opening bid for a picker who has no choice about it: with fewer points
 *  than the lowest bid, 0 and below included, they play for that bid; with exactly as many,
 *  too, unless somebody could outbid them. False when the picker chooses for themselves, or
 *  nobody is to open an auction. */
export function placeForcedOpening(
  game: GameRecord,
  scores: Record<number, number>,
  now = Date.now(),
): boolean {
  const open = liveQuestion(game);
  const [opener, ...others] = open?.stake?.turn ?? [];
  if (!open?.stake || opener === undefined || open.stake.highBid !== null) return false;

  const { minimum } = open.stake;
  const seatScore = scores[opener] ?? 0;
  const canBeOutbid = others.some((seat) => (scores[seat] ?? 0) > minimum);
  if (seatScore > minimum || (seatScore === minimum && canBeOutbid)) return false;

  if (!placeBid(game, { seat: opener, amount: minimum, seatScore, now })) return false;
  passWhoCannotOutbid(game, scores, now);
  return true;
}

/** Puts 0 down, while everyone stakes, for each player with no points: nothing else is theirs
 *  to stake. They still answer. */
export function placeEmptyStakes(game: GameRecord, scores: Record<number, number>): void {
  const open = liveQuestion(game);
  const broke = open?.stakeAll?.pending.filter((seat) => (scores[seat] ?? 0) <= 0) ?? [];
  if (open) for (const seat of broke) putStake(open, seat, 0);
}
