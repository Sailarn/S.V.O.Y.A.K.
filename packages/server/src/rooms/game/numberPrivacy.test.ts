import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { numberGuessesFor } from './numberPrivacy.ts';

const open = {
  reveal: null,
  number: {
    deviation: 0,
    guesses: [
      { seat: 1, value: 1950, off: 5, right: false },
      { seat: 2, value: 1940, off: -5, right: false },
    ],
  },
} as unknown as OpenQuestion;

describe('numberGuessesFor', () => {
  it('shows the table only the guesses while the question runs', () => {
    const seen = numberGuessesFor(open, { host: false, hints: false });

    expect(seen.number?.guesses).toEqual([
      { seat: 1, value: 1950, right: false },
      { seat: 2, value: 1940, right: false },
    ]);
  });

  it('says higher or lower when the room plays with the hint', () => {
    const seen = numberGuessesFor(open, { host: false, hints: true });

    expect(seen.number?.guesses.map((guess) => guess.hint)).toEqual(['lower', 'higher']);
    expect(seen.number?.guesses.some((guess) => 'off' in guess)).toBe(false);
  });

  it('leaves the host how far off each guess was', () => {
    expect(numberGuessesFor(open, { host: true, hints: false })).toBe(open);
  });

  it('shows everyone how far off once the answer is shown', () => {
    const revealed = { ...open, reveal: { right: ['1945'], content: [] } };

    expect(numberGuessesFor(revealed, { host: false, hints: false })).toBe(revealed);
  });
});
