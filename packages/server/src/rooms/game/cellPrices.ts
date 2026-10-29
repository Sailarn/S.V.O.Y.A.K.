import type { BoardRound, SecretPriceState } from '@svoyak/protocol';
import type { PriceRange } from '@svoyak/siq';

// What a picked cell costs, SIGame's way: an auction's turn order and bid range, and a cat's
// price.

/** The round's positive prices, every cell's. */
function roundPrices(round: BoardRound | undefined): number[] {
  return (round?.themes ?? [])
    .flatMap((theme) => theme.questions.map((question) => question.price))
    .filter((price) => price > 0);
}

/** The picker first, then the rest of the seated seats in ascending order, wrapping — a
 *  `stake` auction's own turn order (D-52), and where a `pickerSeat` outside `seatedSeats`
 *  (nobody left in that seat) simply falls back to seat order as it stands. */
export function biddingOrder(seatedSeats: number[], pickerSeat: number | null): number[] {
  const sorted = [...seatedSeats].sort((left, right) => left - right);
  const pickerIndex = pickerSeat === null ? -1 : sorted.indexOf(pickerSeat);
  if (pickerIndex === -1) return sorted;
  return [...sorted.slice(pickerIndex), ...sorted.slice(0, pickerIndex)];
}

/** SIGame's bid step for a round (`GameController.StakeStep`, D-86): the largest power of
 *  ten no bigger than the round's lowest price — 100 for a 100–500 round, 10 for 10–50. */
function roundBidStep(round: BoardRound | undefined, boardPrice: number): number {
  const prices = roundPrices(round);
  const lowest = Math.max(1, prices.length > 0 ? Math.min(...prices) : boardPrice);
  return 10 ** Math.floor(Math.log10(lowest));
}

/** The auction's bid range (D-52, D-86): the pack's own, when it sets one; otherwise
 *  SIGame's — the cell's price to open, any amount above it in the round's bid step, as
 *  high as the bidder can afford. `maximum` is `null` for no ceiling — never `Infinity`,
 *  which crosses the wire to the client as JSON. */
export function stakeRange(
  range: PriceRange | undefined,
  round: BoardRound | undefined,
  boardPrice: number,
): { minimum: number; maximum: number | null; step: number } {
  return {
    minimum: range && range.minimum > 0 ? range.minimum : boardPrice,
    maximum: range && range.maximum > 0 ? range.maximum : null,
    step: range && range.step > 0 ? range.step : roundBidStep(round, boardPrice),
  };
}

function fixedPrice(price: number): SecretPriceState {
  return { minimum: price, maximum: price, step: 0, chosen: price };
}

/** A `secret` question's price, read exactly the way SIGame reads it (D-58). A maximum of
 *  0 means "the round's own lowest or highest positive price" — a range whose step is the
 *  whole distance between them, so only the two ends are allowed. A pack that names no
 *  price keeps the board's own. */
export function secretPriceFrom(
  range: PriceRange | undefined,
  round: BoardRound | undefined,
  boardPrice: number,
): SecretPriceState {
  if (!range) return fixedPrice(boardPrice);

  if (range.maximum === 0) {
    const prices = roundPrices(round);
    if (prices.length === 0) return fixedPrice(boardPrice);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    if (lowest === highest) return fixedPrice(lowest);
    return { minimum: lowest, maximum: highest, step: highest - lowest, chosen: null };
  }

  if (range.minimum === range.maximum) return fixedPrice(range.minimum);
  return { minimum: range.minimum, maximum: range.maximum, step: range.step, chosen: null };
}
