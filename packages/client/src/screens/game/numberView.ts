import type { NumberGuess, OpenQuestion } from '@svoyak/protocol';

/** The guesses the table sees on a number question: every one once the answer is shown;
 *  before that the wrong ones only, for whoever answers next. */
export function visibleGuesses(open: Pick<OpenQuestion, 'number' | 'reveal'>): NumberGuess[] {
  const guesses = open.number?.guesses ?? [];
  return open.reveal ? guesses : guesses.filter((guess) => !guess.right);
}

/** How far off a guess was, signed: `+6` above the answer, `−1` below, `0` on it. */
export function offText(off: number): string {
  const size = Number(Math.abs(off).toFixed(4));
  if (off > 0) return `+${size}`;
  if (off < 0) return `−${size}`;
  return '0';
}
