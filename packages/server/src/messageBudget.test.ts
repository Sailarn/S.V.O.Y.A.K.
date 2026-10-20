import { describe, expect, it } from 'vitest';
import { messageBudget } from './messageBudget.ts';

describe('messageBudget', () => {
  it('lets a burst through, drops what follows, and refills as time passes', () => {
    let now = 5_000;
    const withinBudget = messageBudget({ burst: 3, perSecond: 2 }, () => now);

    const burst = [1, 2, 3, 4].map(() => withinBudget());
    now += 500;
    const refilled = [1, 2].map(() => withinBudget());

    expect(burst).toEqual([true, true, true, false]);
    expect(refilled).toEqual([true, false]);
  });
});
