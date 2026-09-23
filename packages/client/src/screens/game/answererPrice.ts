import type { OpenQuestion } from '@svoyak/protocol';

/** What the seat holding the floor plays for — the same rule the server scores by: the bid
 *  it won a `stake` auction at, the price it chose for a `secret` question (D-58), or
 *  otherwise the board's own. */
export function answererPrice(
  open: Pick<OpenQuestion, 'kind' | 'stake' | 'secretPrice'>,
  boardPrice: number,
): number {
  if (open.kind === 'stake' && open.stake?.highBid != null) return open.stake.highBid;
  return open.secretPrice?.chosen ?? boardPrice;
}
