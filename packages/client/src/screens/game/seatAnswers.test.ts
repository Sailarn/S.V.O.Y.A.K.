import type { OpenQuestion } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { seatAnswers } from '@/screens/game/seatAnswers.ts';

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
});
