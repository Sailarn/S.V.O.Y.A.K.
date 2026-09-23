const WHOLE_NUMBER = /^-?\d{1,10}$/;

/** A score the host typed, or null for anything that is not a whole number. A typographic
 *  minus (−) counts as a minus: it is what the score itself is printed with. */
export function parseScore(text: string): number | null {
  const normalised = text.trim().replace('−', '-');
  return WHOLE_NUMBER.test(normalised) ? Number(normalised) : null;
}
