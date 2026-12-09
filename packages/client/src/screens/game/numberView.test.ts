import type { NumberGuess } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { offText, visibleGuesses } from '@/screens/game/numberView';

const GUESSES: NumberGuess[] = [
  { seat: 1, value: 1920, off: 6, right: false },
  { seat: 2, value: 1914, off: 0, right: true },
];

describe('visibleGuesses', () => {
  it('shows the wrong guesses only before the answer', () => {
    const guesses = visibleGuesses({ number: { deviation: 0, guesses: GUESSES }, reveal: null });

    expect(guesses.map((guess) => guess.seat)).toEqual([1]);
  });
});

describe('offText', () => {
  it('signs how far off a guess was', () => {
    const texts = [offText(6), offText(-1.5), offText(0)];

    expect(texts).toEqual(['+6', '−1.5', '0']);
  });
});
