import { describe, expect, it } from 'vitest';
import { countdownText } from '@/screens/parts/JoinRefusal';

describe('countdownText', () => {
  it('reads minutes and seconds, rounding a part second up', () => {
    expect(countdownText(135_000)).toBe('2:15');
    expect(countdownText(59_100)).toBe('1:00');
    expect(countdownText(4_000)).toBe('0:04');
  });

  it('never goes below zero', () => {
    expect(countdownText(-5_000)).toBe('0:00');
  });
});
