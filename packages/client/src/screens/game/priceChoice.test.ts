import { describe, expect, it } from 'vitest';
import { endsOnly, sliderStep } from '@/screens/game/priceChoice.ts';

describe('endsOnly', () => {
  it("offers just the two ends for the round's lowest-or-highest choice", () => {
    expect(endsOnly({ minimum: 100, maximum: 500, step: 400 })).toEqual([100, 500]);
  });

  it('offers a free range as a range, not a pair', () => {
    expect(endsOnly({ minimum: 500, maximum: 1000, step: 0 })).toBeNull();
    expect(endsOnly({ minimum: 100, maximum: 500, step: 100 })).toBeNull();
  });
});

describe('sliderStep', () => {
  it("keeps the pack's own step", () => {
    expect(sliderStep({ minimum: 100, maximum: 500, step: 100 })).toBe(100);
  });

  it('picks the roundest step both ends sit on, when any amount goes', () => {
    expect(sliderStep({ minimum: 500, maximum: 1000, step: 0 })).toBe(100);
    expect(sliderStep({ minimum: 0, maximum: 2350, step: 0 })).toBe(50);
    expect(sliderStep({ minimum: 0, maximum: 1234, step: 0 })).toBe(1);
  });
});
