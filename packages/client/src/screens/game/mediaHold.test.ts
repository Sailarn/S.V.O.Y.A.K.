import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { mediaHeld } from '@/screens/game/mediaHold.ts';

type Question = Pick<OpenQuestion, 'kind' | 'race' | 'reveal'>;
const running: Question = { kind: 'simple', race: null, reveal: null };
const attempt: Question = { ...running, race: { openedAt: 1_000, winnerSeat: 2 } };
const revealed: Question = { ...running, reveal: { right: ['Borat'], content: [] } };

describe('mediaHeld', () => {
  it("lets the question's own media play while nobody holds the floor", () => {
    expect(mediaHeld({ open: running, paused: false, part: 'question' })).toBe(false);
  });

  it('holds everything while the host has the game paused', () => {
    expect(mediaHeld({ open: running, paused: true, part: 'question' })).toBe(true);
    expect(mediaHeld({ open: revealed, paused: true, part: 'answer' })).toBe(true);
  });

  it("holds the question's media while somebody who won the buzzer is answering", () => {
    expect(mediaHeld({ open: attempt, paused: false, part: 'question' })).toBe(true);
  });

  it('never holds for a hand-over, an auction or everyone answering — they hold the floor from the start', () => {
    for (const kind of ['secret', 'stake', 'forAll', 'stakeAll'] as const) {
      expect(mediaHeld({ open: { ...attempt, kind }, paused: false, part: 'question' })).toBe(
        false,
      );
    }
  });

  it("gives way to the answer's own media once the answer is revealed", () => {
    expect(mediaHeld({ open: revealed, paused: false, part: 'question' })).toBe(true);
    expect(mediaHeld({ open: revealed, paused: false, part: 'answer' })).toBe(false);
  });
});
