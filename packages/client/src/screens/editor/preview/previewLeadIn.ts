import type { OpenQuestion } from '@svoyak/protocol';
import {
  chooseAnswerer,
  chooseSecretPrice,
  passBid,
  placeBid,
  setStake,
} from '@svoyak/server/game/handover.ts';
import { SECRET_KINDS } from '@svoyak/siq';
import { type PreviewGame, RECEIVER } from '@/screens/editor/preview/previewGame';

/** One bid takes the auction: whoever opens it names `amount`, and everybody else passes. */
export function takeAuction({ record, scores }: PreviewGame, amount: number, now: number): void {
  const stake = record.open?.stake;
  const seat = stake?.turn[0];
  if (!stake || seat === undefined) return;
  if (!placeBid(record, { seat, amount, seatScore: scores[seat] ?? 0, now })) return;
  for (const other of stake.turn.filter((each) => each !== seat)) passBid(record, other, now);
}

/** Everybody stakes half their score, to a round ten. */
function stakeAll({ record, scores }: PreviewGame, seats: number[]): void {
  for (const seat of seats) {
    const seatScore = scores[seat] ?? 0;
    setStake(record, { seat, amount: Math.round(seatScore / 20) * 10, seatScore });
  }
}

/** Settles, all at once, the screen some questions have before they are shown: a cat given
 *  away, its price, an auction, the stakes. Null when the question has none left. */
export function leadInMove(game: PreviewGame, open: OpenQuestion): ((now: number) => void) | null {
  const { record } = game;
  const { stake } = open;
  if (SECRET_KINDS.includes(open.kind) && open.race === null) {
    return (now) => chooseAnswerer(record, RECEIVER, now);
  }
  const price = open.secretPrice;
  if (price?.chosen === null) return () => chooseSecretPrice(record, price.maximum);
  if (stake && open.race === null) return (now) => takeAuction(game, stake.minimum, now);
  const staking = open.stakeAll?.pending ?? [];
  return staking.length > 0 ? () => stakeAll(game, staking) : null;
}
