import { describe, expect, it } from 'vitest';
import { costRange } from './questionType.ts';

const range = (cost: string) => costRange(cost).numberSet;

describe('costRange', () => {
  it('reads one price, a range with its step, and a range whose step is the whole of it', () => {
    expect(range('500')).toEqual({ '@minimum': '500', '@maximum': '500', '@step': '0' });
    expect(range('[100;1000]/200')).toEqual({
      '@minimum': '100',
      '@maximum': '1000',
      '@step': '200',
    });
    expect(range('[100;500]')).toEqual({ '@minimum': '100', '@maximum': '500', '@step': '400' });
  });

  it('reads nothing as all zeros — the round’s own lowest and highest price', () => {
    expect(range('')).toEqual({ '@minimum': '0', '@maximum': '0', '@step': '0' });
    expect(range('cheap')).toEqual({ '@minimum': '0', '@maximum': '0', '@step': '0' });
  });
});
