import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { answeringSeat, seatAnswers } from '@/screens/game/seatAnswers.ts';

describe('seatAnswers', () => {
  it('has nothing to show between questions', () => {
    expect(seatAnswers(null)).toEqual({});
  });

  it('shows a judged seat its answer, verdict and points; a sent one only that it was sent', () => {
    const open: Pick<OpenQuestion, 'answers' | 'verdicts'> = {
      answers: { 1: 'Борат', 2: null },
      verdicts: { 1: { outcome: 'right', delta: 500 }, 3: { outcome: 'wrong', delta: -500 } },
    };

    expect(seatAnswers(open)).toEqual({
      1: { text: 'Борат', verdict: { outcome: 'right', delta: 500 } },
      2: { text: null },
      3: { verdict: { outcome: 'wrong', delta: -500 } },
    });
  });

  it('shows every seat that pressed how fast it was', () => {
    const open: Pick<OpenQuestion, 'answers' | 'verdicts' | 'presses'> = {
      answers: {},
      verdicts: { 1: { outcome: 'right', delta: 500 } },
      presses: { 1: 420, 2: 516 },
    };

    expect(seatAnswers(open)).toEqual({
      1: { verdict: { outcome: 'right', delta: 500 }, pressMs: 420 },
      2: { pressMs: 516 },
    });
  });
});

describe('answeringSeat', () => {
  it('is whoever holds the floor until the verdict', () => {
    const race = { openedAt: 0, winnerSeat: 2 };

    expect(answeringSeat({ race, reveal: null })).toBe(2);
    expect(answeringSeat({ race, reveal: { right: ['A'], content: [] } })).toBeNull();
  });

  it('is nobody while the buzzers are open, or between questions', () => {
    expect(answeringSeat({ race: { openedAt: 0, winnerSeat: null }, reveal: null })).toBeNull();
    expect(answeringSeat({ race: null, reveal: null })).toBeNull();
    expect(answeringSeat(null)).toBeNull();
  });
});
