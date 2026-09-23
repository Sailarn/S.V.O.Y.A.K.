import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { mayWrite, writingState } from '@/screens/game/writing.ts';

type Question = Pick<
  OpenQuestion,
  'allAnswer' | 'answerDeadline' | 'answers' | 'race' | 'reveal' | 'options' | 'secretPrice'
>;
const forAll: Question = {
  allAnswer: { pending: [1, 2] },
  answerDeadline: null,
  answers: {},
  race: null,
  reveal: null,
};
const writing: Question = { ...forAll, answerDeadline: 30_000 };

describe('writingState', () => {
  it('has not begun before the host opens it', () => {
    expect(writingState(forAll, 10_000)).toBe('notOpen');
  });

  it('runs until the clock is out, and ends then', () => {
    expect(writingState(writing, 10_000)).toBe('writing');
    expect(writingState(writing, 30_000)).toBe('closed');
  });

  it('ends early once every seat has sent', () => {
    expect(writingState({ ...writing, answers: { 1: 'a', 2: null } }, 10_000)).toBe('closed');
  });

  it('is not a thing for a question answered by one seat at a time', () => {
    const { allAnswer: _none, ...single } = writing;

    expect(writingState(single, 10_000)).toBe('none');
  });
});

describe('mayWrite', () => {
  it('lets every waiting seat type while everyone is writing', () => {
    expect(mayWrite(writing, { seat: 2, now: 10_000 })).toBe(true);
    expect(mayWrite(writing, { seat: 3, now: 10_000 })).toBe(false);
    expect(mayWrite(writing, { seat: 2, now: 31_000 })).toBe(false);
    expect(mayWrite(forAll, { seat: 2, now: 10_000 })).toBe(false);
  });

  it('lets the seat holding the floor type, alone', () => {
    const { allAnswer: _none, ...single } = {
      ...writing,
      race: { openedAt: 1, winnerSeat: 2 },
      answerDeadline: 30_000,
    };

    expect(mayWrite(single, { seat: 2, now: 10_000 })).toBe(true);
    expect(mayWrite(single, { seat: 1, now: 10_000 })).toBe(false);
  });

  it('never for a lettered-options question, a price still to choose, or once decided', () => {
    const { allAnswer: _none, ...single } = {
      ...writing,
      race: { openedAt: 1, winnerSeat: 2 },
    };
    const option = { label: 'A', content: [] };

    expect(mayWrite({ ...single, options: [option] }, { seat: 2, now: 10_000 })).toBe(false);
    expect(
      mayWrite(
        { ...single, secretPrice: { minimum: 1, maximum: 2, step: 1, chosen: null } },
        { seat: 2, now: 10_000 },
      ),
    ).toBe(false);
    expect(
      mayWrite({ ...single, reveal: { right: [], content: [] } }, { seat: 2, now: 10_000 }),
    ).toBe(false);
  });
});
