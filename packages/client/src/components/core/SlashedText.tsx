import { Fragment } from 'react';
import { partsAtSlashes } from '@/lib/partsAtSlashes';

/** A pack's words, where a long list written with slashes and no spaces may break after a
 *  slash rather than run off its box or be cut inside a name. */
export function SlashedText({ text }: { text: string }) {
  return partsAtSlashes(text).map((part, index) => (
    // The parts of one fixed text, in its own order.
    // biome-ignore lint/suspicious/noArrayIndexKey: see above.
    <Fragment key={index}>
      {index > 0 ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}
