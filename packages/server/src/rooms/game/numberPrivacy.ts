import type { NumberGuess, OpenQuestion } from '@svoyak/protocol';

/** What a screen sees of a number question's guesses (D-224). Until the answer is shown, how
 *  far off each was stays with the host — the guess minus it is the answer — and the rest of
 *  the table sees the guess, with whether the answer is higher or lower when the room plays
 *  with that hint. */
export function numberGuessesFor(
  open: OpenQuestion,
  seen: { host: boolean; hints: boolean },
): OpenQuestion {
  if (!open.number || open.reveal || seen.host) return open;
  const guesses = open.number.guesses.map((guess) => shownGuess(guess, seen.hints));
  return { ...open, number: { ...open.number, guesses } };
}

function shownGuess({ off, ...guess }: NumberGuess, hints: boolean): NumberGuess {
  if (!hints || guess.right || off === undefined || off === 0) return guess;
  return { ...guess, hint: off > 0 ? 'lower' : 'higher' };
}
