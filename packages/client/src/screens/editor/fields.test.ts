import { describe, expect, it } from 'vitest';
import { numberWithin } from '@/screens/editor/fields';

describe('numberWithin', () => {
  it('takes a number between the two as it is, with a comma for its point too', () => {
    const accept = numberWithin(0.02, 0.25);

    expect(accept(' 0,1 ')).toBe('0.1');
  });

  it('brings a number past either end to that end', () => {
    const accept = numberWithin(0.02, 0.25);

    expect(accept('0.3')).toBe('0.25');
    expect(accept('0.001')).toBe('0.02');
  });

  it('refuses what is not a number', () => {
    const accept = numberWithin(0, 1);

    expect(accept('left')).toBeNull();
  });
});
