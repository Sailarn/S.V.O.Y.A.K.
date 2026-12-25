import type { StakeState } from '@svoyak/protocol';

/** The amounts the bidder at the front of an auction may name (D-86), the same rule the
 *  server checks: from the opening minimum — or one step over the high bid — up to the
 *  least of the pack's ceiling and what the bidder can afford (the minimum itself is always
 *  affordable), on the auction's own steps. Null when not even the lowest fits: the bidder
 *  can then only go all in, or pass. */
export function bidRange(
  stake: Pick<StakeState, 'minimum' | 'maximum' | 'step' | 'highBid'>,
  score: number,
): { lowest: number; highest: number } | null {
  const { minimum, maximum, step, highBid } = stake;
  const onStep = (amount: number, round: (value: number) => number) =>
    minimum + round((amount - minimum) / step) * step;

  const lowest = highBid === null ? minimum : onStep(highBid + step, Math.ceil);
  const ceiling = Math.min(maximum ?? Number.POSITIVE_INFINITY, Math.max(score, minimum));
  const highest = onStep(ceiling, Math.floor);
  return highest >= lowest ? { lowest, highest } : null;
}

/** Whether the bidder may put up everything they have (D-241): more than the high bid, and
 *  never less than the auction opens at. */
export function mayGoAllIn(stake: Pick<StakeState, 'minimum' | 'highBid'>, score: number): boolean {
  return stake.highBid === null ? score >= stake.minimum : score > stake.highBid;
}
