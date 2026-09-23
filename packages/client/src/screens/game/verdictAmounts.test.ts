import { describe, expect, it } from 'vitest';
import {
  seatVerdictAmounts,
  verdictAmounts,
  withMultiplier,
} from '@/screens/game/verdictAmounts.ts';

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

describe('seatVerdictAmounts', () => {
  const forAll = { kind: 'forAll' as const };

  it('plays an everyone-answers question for the board price, under the penalty rule', () => {
    expect(seatVerdictAmounts(forAll, { seat: 1, boardPrice: 400, penalty: true })).toEqual({
      right: 400,
      wrong: 400,
    });
    expect(seatVerdictAmounts(forAll, { seat: 1, boardPrice: 400, penalty: false })).toEqual({
      right: 400,
      wrong: 0,
    });
  });

  it("plays an everyone-stakes question for each seat's own stake, always at risk", () => {
    const stakeAll = {
      kind: 'stakeAll' as const,
      stakeAll: { seats: [1, 2], pending: [], stakes: { 1: 700, 2: 0 } },
    };

    expect(seatVerdictAmounts(stakeAll, { seat: 1, boardPrice: 500, penalty: false })).toEqual({
      right: 700,
      wrong: 700,
    });
  });
});

describe('withMultiplier', () => {
  it('scales both outcomes, rounding to whole points', () => {
    expect(withMultiplier({ right: 300, wrong: 300 }, 1.25)).toEqual({ right: 375, wrong: 375 });
    expect(withMultiplier({ right: 250, wrong: 0 }, 0.75)).toEqual({ right: 188, wrong: 0 });
  });
});
