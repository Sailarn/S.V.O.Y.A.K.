import { describe, expect, it } from 'vitest';
import { parseScore } from '@/screens/game/parseScore.ts';

describe('parseScore', () => {
  it('reads a whole number, negative too', () => {
    expect(parseScore('1200')).toBe(1200);
    expect(parseScore(' -300 ')).toBe(-300);
    expect(parseScore('0')).toBe(0);
  });

  it('reads the minus sign a keyboard may type as a dash', () => {
    expect(parseScore('−400')).toBe(-400);
  });

  it('refuses anything that is not a whole number', () => {
    expect(parseScore('')).toBeNull();
    expect(parseScore('12.5')).toBeNull();
    expect(parseScore('abc')).toBeNull();
    expect(parseScore('10e3')).toBeNull();
  });
});
