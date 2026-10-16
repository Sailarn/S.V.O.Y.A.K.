import { describe, expect, it } from 'vitest';
import { seatAfter, seatOnPad } from '@/screens/game/judgingOrder';

describe('seatOnPad', () => {
  it('is the seat the host chose, while it is still taking part', () => {
    const allAnswer = {
      pending: [1, 2, 3],
      marks: { 2: { outcome: 'right' as const, multiplier: 1 } },
    };

    expect(seatOnPad(allAnswer, 2)).toBe(2);
  });

  it('is the first seat without a mark when the host chose none', () => {
    const allAnswer = {
      pending: [1, 2, 3],
      marks: { 1: { outcome: 'wrong' as const, multiplier: 1 } },
    };

    expect(seatOnPad(allAnswer, null)).toBe(2);
    expect(seatOnPad(allAnswer, 7)).toBe(2);
  });

  it('is nobody once every seat has a mark and none is chosen', () => {
    const allAnswer = { pending: [1], marks: { 1: { outcome: 'wrong' as const, multiplier: 1 } } };

    expect(seatOnPad(allAnswer, null)).toBeNull();
  });
});

describe('seatAfter', () => {
  it('is the next seat without a mark, going round past the last', () => {
    const allAnswer = {
      pending: [1, 2, 3, 4],
      marks: { 4: { outcome: 'right' as const, multiplier: 1 } },
    };

    expect(seatAfter(allAnswer, 2)).toBe(3);
    expect(seatAfter(allAnswer, 3)).toBe(1);
  });

  it('is nobody when every other seat has a mark', () => {
    const allAnswer = {
      pending: [1, 2],
      marks: { 2: { outcome: 'right' as const, multiplier: 1 } },
    };

    expect(seatAfter(allAnswer, 1)).toBeNull();
  });
});
