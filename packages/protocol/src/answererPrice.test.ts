import { describe, expect, it } from 'vitest';
import type { OpenQuestion } from './game.ts';
import { answererPrice } from './questionFlow.ts';

const simple = { kind: 'simple' } as const;

describe('answererPrice', () => {
  it("is the board's own price for a plain question", () => {
    expect(answererPrice(simple, 300)).toBe(300);
  });

  it("is double the board's for a no-risk question", () => {
    expect(answererPrice({ kind: 'noRisk' }, 300)).toBe(600);
  });

  it('is the winning bid once a stake auction has one', () => {
    const stake: Pick<OpenQuestion, 'kind' | 'stake' | 'secretPrice'> = {
      kind: 'stake',
      stake: { turn: [2], highBid: 700, highBidder: 2, minimum: 100, maximum: null, step: 100 },
    };

    expect(answererPrice(stake, 300)).toBe(700);
  });

  it("is a secret question's chosen price", () => {
    const secret: Pick<OpenQuestion, 'kind' | 'stake' | 'secretPrice'> = {
      kind: 'secret',
      secretPrice: { minimum: 100, maximum: 500, step: 400, chosen: 500 },
    };

    expect(answererPrice(secret, 300)).toBe(500);
  });

  it('takes an equal share off for every wrong choice it has fallen for', () => {
    const options = ['A', 'B', 'C', 'D'].map((label) => ({ label, content: [] }));
    const prices = [0, 1, 2, 3].map((priceDrops) =>
      answererPrice({ kind: 'simple', options, priceDrops }, 100),
    );

    expect(prices).toEqual([100, 75, 50, 25]);
  });

  it('stays in whole points where the shares do not divide evenly', () => {
    const options = ['A', 'B', 'C'].map((label) => ({ label, content: [] }));

    expect(answererPrice({ kind: 'simple', options, priceDrops: 1 }, 100)).toBe(67);
  });

  it('falls back to the board price while nothing is chosen yet', () => {
    const secret: Pick<OpenQuestion, 'kind' | 'stake' | 'secretPrice'> = {
      kind: 'secret',
      secretPrice: { minimum: 100, maximum: 500, step: 400, chosen: null },
    };

    expect(answererPrice(secret, 300)).toBe(300);
  });
});
