import type { SecretPriceState } from '@svoyak/protocol';

type PriceRange = Pick<SecretPriceState, 'minimum' | 'maximum' | 'step'>;

/** SIGame's "the round's lowest or highest price" (D-58) is a range whose step spans the
 *  whole of it — only the two ends are allowed, so they are offered as two buttons. Null
 *  for a range that allows amounts in between. */
export function endsOnly(price: PriceRange): [number, number] | null {
  const spansWholeRange = price.step === price.maximum - price.minimum;
  return spansWholeRange && price.minimum < price.maximum ? [price.minimum, price.maximum] : null;
}

const ROUND_STEPS = [100, 50, 10];

/** How far one notch of the slider moves. The pack's own step when it sets one; when any
 *  amount goes, the roundest step both ends of the range sit on, so dragging lands on
 *  numbers a table can say out loud. */
export function sliderStep(price: PriceRange): number {
  if (price.step > 0) return price.step;
  return ROUND_STEPS.find((step) => price.minimum % step === 0 && price.maximum % step === 0) ?? 1;
}
