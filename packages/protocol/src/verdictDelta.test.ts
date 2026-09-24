import { describe, expect, it } from 'vitest';
import { verdictDelta } from './questionFlow.ts';

const penalty = { penalty: true };
const lenient = { penalty: false };

describe('verdictDelta', () => {
  it('earns the price for a right answer, scaled by the multiplier', () => {
    expect(verdictDelta(penalty, 'simple', { outcome: 'right', price: 300, multiplier: 1.5 })).toBe(
      450,
    );
  });

  it('costs the price for a wrong one only under the penalty', () => {
    expect(verdictDelta(penalty, 'simple', { outcome: 'wrong', price: 300, multiplier: 1 })).toBe(
      -300,
    );
    expect(verdictDelta(lenient, 'simple', { outcome: 'wrong', price: 300, multiplier: 1 })).toBe(
      0,
    );
  });

  it('never costs on a no-risk question, and always on an auction', () => {
    expect(verdictDelta(penalty, 'noRisk', { outcome: 'wrong', price: 600, multiplier: 1 })).toBe(
      0,
    );
    expect(verdictDelta(lenient, 'stake', { outcome: 'wrong', price: 700, multiplier: 1 })).toBe(
      -700,
    );
  });

  it('moves nothing for a pass, whatever the rest', () => {
    expect(verdictDelta(penalty, 'stake', { outcome: 'pass', price: 700, multiplier: 2 })).toBe(0);
  });
});
