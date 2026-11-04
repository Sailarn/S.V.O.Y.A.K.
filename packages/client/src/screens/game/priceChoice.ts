import type { SecretPriceState } from '@svoyak/protocol';

type PriceRange = Pick<SecretPriceState, 'minimum' | 'maximum' | 'step'>;

/** SIGame's "the round's lowest or highest price" (D-58) is a range whose step spans the
 *  whole of it — only the two ends are allowed, so they are offered as two buttons. Null
 *  for a range that allows amounts in between. */
export function endsOnly(price: PriceRange): [number, number] | null {
  const spansWholeRange = price.step === price.maximum - price.minimum;
  return spansWholeRange && price.minimum < price.maximum ? [price.minimum, price.maximum] : null;
}
