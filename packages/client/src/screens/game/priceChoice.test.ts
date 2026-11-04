import { describe, expect, it } from 'vitest';
import { endsOnly } from '@/screens/game/priceChoice.ts';

describe('endsOnly', () => {
  it("offers just the two ends for the round's lowest-or-highest choice", () => {
    expect(endsOnly({ minimum: 100, maximum: 500, step: 400 })).toEqual([100, 500]);
  });

  it('offers a free range as a range, not a pair', () => {
    expect(endsOnly({ minimum: 500, maximum: 1000, step: 0 })).toBeNull();
    expect(endsOnly({ minimum: 100, maximum: 500, step: 100 })).toBeNull();
  });
});
