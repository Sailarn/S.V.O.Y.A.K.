import { passBid, passWhoCannotOutbid, placeBid, putStake } from './handover.ts';
import { type GameRecord, liveQuestion } from './record.ts';

/** What somebody skipped has at stake, as in SIGame: they still answer for it. */
const SKIPPED_STAKE = 1;

/** Never more than they have: with 0 points or fewer there is nothing to win either (D-241). */
const skippedStake = (score: number) => Math.min(SKIPPED_STAKE, Math.max(score, 0));

/** The host stops waiting for somebody slow (D-236). While everyone stakes, `seat` — or, with
 *  none named, everybody still thinking — stakes 1, or 0 with no points to their name, and plays on. In an auction the one whose
 *  turn it is passes, or bids the least there is when nobody has bid yet. Refused when nobody
 *  is waited for. */
export function skipWaiting(
  game: GameRecord,
  { seat, scores }: { seat?: number | undefined; scores: Record<number, number> },
  now = Date.now(),
): boolean {
  const open = liveQuestion(game);
  if (!open) return false;

  const pending = open.stakeAll?.pending ?? [];
  if (pending.length > 0) {
    const skipped = seat === undefined ? [...pending] : pending.filter((entry) => entry === seat);
    for (const entry of skipped) putStake(open, entry, skippedStake(scores[entry] ?? 0));
    return skipped.length > 0;
  }

  const bidder = open.race === null ? open.stake?.turn[0] : undefined;
  if (!open.stake || bidder === undefined) return false;
  if (open.stake.highBid !== null) return passBid(game, bidder, now);
  const opening = { seat: bidder, amount: open.stake.minimum, seatScore: scores[bidder] ?? 0, now };
  if (!placeBid(game, opening)) return false;
  passWhoCannotOutbid(game, scores, now);
  return true;
}
