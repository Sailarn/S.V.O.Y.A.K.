import { describe, expect, it } from 'vitest';
import { scoreText, signed } from '@/screens/game/scoreText';

describe('scoreText', () => {
  it('prints a negative score with the true minus, not a hyphen', () => {
    expect(scoreText(-100)).toBe('−100');
  });

  it('prints zero and a positive score as they are', () => {
    expect(scoreText(0)).toBe('0');
    expect(scoreText(400)).toBe('400');
  });
});

describe('signed', () => {
  it('gives a gain its plus and a loss the true minus', () => {
    expect(signed(800)).toBe('+800');
    expect(signed(-200)).toBe('−200');
    expect(signed(0)).toBe('0');
  });
});
