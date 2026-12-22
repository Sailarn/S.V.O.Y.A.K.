/** Number questions (`answerType="number"`, SIGame's own type): the answer is a number, and
 *  any guess within the pack's `answerDeviation` of the right one counts. */

/** A guess as a player made it, on the open question — judged, so public: how far off it
 *  was, signed (above the answer is positive). */
export interface NumberGuess {
  seat: number;
  value: number;
  /** How far off, signed. Kept from the table until the answer is shown (D-224): the guess
   *  minus this is the answer. The host, who sees the answer anyway, always has it. */
  off?: number;
  right: boolean;
  /** Where the answer lies from a wrong guess, when the room plays with the hint (D-224). */
  hint?: 'higher' | 'lower';
}

/** A number question, on the open question: how far off still counts, and every judged
 *  guess so far — a wrong one stays up for whoever answers next. */
export interface NumberQuestion {
  deviation: number;
  guesses: NumberGuess[];
}

/** The longest number a guess may be typed as. */
export const MAX_NUMBER_LENGTH = 24;

/** A number as people type it: a comma or a dot for the decimals, spaces between thousands
 *  — null when it is no number. */
export function parseNumber(text: string | null | undefined): number | null {
  const cleaned = (text ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!/^[-−]?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned.replace('−', '-'));
}

/** A guess judged against the right answer. */
export function judgeGuess(
  value: number,
  rightAnswer: number,
  deviation: number,
): { off: number; right: boolean } {
  const off = value - rightAnswer;
  return { off, right: Math.abs(off) <= deviation };
}
