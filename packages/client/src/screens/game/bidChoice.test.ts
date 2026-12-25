import { describe, expect, it } from 'vitest';
import { bidRange, mayGoAllIn } from '@/screens/game/bidChoice.ts';

const auction = { minimum: 200, maximum: null, step: 100, highBid: null };

describe('bidRange', () => {
  it('opens at the minimum and runs to what the bidder can afford', () => {
    expect(bidRange(auction, 1_000)).toEqual({ lowest: 200, highest: 1_000 });
  });

  it('rises from one step over the high bid', () => {
    expect(bidRange({ ...auction, highBid: 400 }, 1_000)).toEqual({ lowest: 500, highest: 1_000 });
  });

  it("keeps to the auction's own steps, and to the pack's ceiling", () => {
    expect(bidRange({ ...auction, maximum: 750 }, 1_050)).toEqual({ lowest: 200, highest: 700 });
  });

  it('always lets the opening minimum be bid, even with nothing to spend', () => {
    expect(bidRange(auction, -300)).toEqual({ lowest: 200, highest: 200 });
  });

  it('is null once the next raise is more than the bidder has', () => {
    expect(bidRange({ ...auction, highBid: 900 }, 950)).toBeNull();
  });
});

describe('mayGoAllIn', () => {
  it('never opens an auction below its minimum', () => {
    expect([-300, 0, 199, 200].map((score) => mayGoAllIn(auction, score))).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('takes more than the high bid once there is one', () => {
    const raised = { ...auction, highBid: 400 };

    expect([400, 401].map((score) => mayGoAllIn(raised, score))).toEqual([false, true]);
  });
});
