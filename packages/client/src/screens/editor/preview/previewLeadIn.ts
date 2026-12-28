import type { OpenQuestion } from '@svoyak/protocol';
import {
  chooseAnswerer,
  chooseSecretPrice,
  passBid,
  passWhoCannotOutbid,
  placeBid,
  setStake,
} from '@svoyak/server/game/handover.ts';
import { SECRET_KINDS } from '@svoyak/siq';
import {
  byPlayer,
  type PreviewGame,
  type PreviewMove,
  RIVAL,
} from '@/screens/editor/preview/previewGame';

/** The bidder at the front of an auction: the first opens at its lowest bid, the second raises
 *  it once, everybody else passes. */
function bid(game: PreviewGame, seat: number, now: number): void {
  const { record, scores } = game;
  const stake = record.open?.stake;
  if (!stake) return;

  const amount = stake.highBid === null ? stake.minimum : stake.highBid + stake.step;
  const raises = stake.highBid === null || seat === RIVAL;
  const offer = { seat, amount, seatScore: scores[seat] ?? 0, now };
  if (!raises || !placeBid(record, offer)) passBid(record, seat, now);
  passWhoCannotOutbid(record, scores, now);
}

/** Half the score, to a round ten; the third player puts up everything. */
function stakeOf(seat: number, score: number): number {
  return seat > RIVAL ? score : Math.round(score / 20) * 10;
}

/** The players' own steps before some questions: a cat given away and priced, an auction, the
 *  stakes. Null when nobody has any left to make. */
export function leadInMove(game: PreviewGame, open: OpenQuestion): PreviewMove | null {
  const { record, scores } = game;
  if (SECRET_KINDS.includes(open.kind) && open.race === null) {
    return byPlayer((now) => chooseAnswerer(record, RIVAL, now));
  }
  const price = open.secretPrice;
  if (price?.chosen === null) return byPlayer(() => chooseSecretPrice(record, price.maximum));

  const bidder = open.race === null ? open.stake?.turn[0] : undefined;
  if (bidder !== undefined) return byPlayer((now) => bid(game, bidder, now));

  const staker = open.stakeAll?.pending[0];
  if (staker === undefined) return null;
  const seatScore = scores[staker] ?? 0;
  const amount = stakeOf(staker, seatScore);
  return byPlayer(() => setStake(record, { seat: staker, amount, seatScore }));
}
