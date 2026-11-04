/** The amounts a field allows: from `lowest` to `highest`, in `step`s counted from `lowest`. */
export interface AmountLimits {
  lowest: number;
  highest: number;
  step: number;
}

/** What a typed amount comes to: within the limits, on the nearest allowed step — the lowest
 *  for anything that isn't a number yet. */
export function amountWithin(typed: string, limits: AmountLimits): number {
  const { lowest, highest, step } = limits;
  const number = Number(typed.replace(/\s/g, ''));
  if (typed.trim() === '' || !Number.isFinite(number)) return lowest;
  const clamped = Math.min(Math.max(number, lowest), highest);
  if (step <= 0) return Math.round(clamped);
  const snapped = lowest + Math.round((clamped - lowest) / step) * step;
  return Math.min(snapped, highest);
}
