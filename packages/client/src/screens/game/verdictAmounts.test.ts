import { describe, expect, it } from 'vitest';
import { verdictAmounts } from '@/screens/game/verdictAmounts.ts';

describe('verdictAmounts', () => {
  it('gains and loses the board price under the penalty rule', () => {
    expect(verdictAmounts({ kind: 'simple' }, 300, true)).toEqual({ right: 300, wrong: 300 });
  });

  it('loses nothing when the room plays without the penalty', () => {
    expect(verdictAmounts({ kind: 'simple' }, 300, false)).toEqual({ right: 300, wrong: 0 });
  });

  it('never costs anything on a noRisk question', () => {
    expect(verdictAmounts({ kind: 'noRisk' }, 300, true)).toEqual({ right: 300, wrong: 0 });
  });

  it('always costs the winning bid on a stake question, penalty rule or not', () => {
    const stake = {
      kind: 'stake' as const,
      stake: { turn: [1], highBid: 700, highBidder: 1, minimum: 100, maximum: null, step: 100 },
    };

    expect(verdictAmounts(stake, 300, false)).toEqual({ right: 700, wrong: 700 });
  });

  it('plays a secret question for its chosen price', () => {
    const secret = {
      kind: 'secret' as const,
      secretPrice: { minimum: 100, maximum: 500, step: 400, chosen: 100 },
    };

    expect(verdictAmounts(secret, 300, true)).toEqual({ right: 100, wrong: 100 });
  });
});
