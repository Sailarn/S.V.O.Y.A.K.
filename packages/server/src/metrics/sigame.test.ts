import { describe, expect, it } from 'vitest';
import { timeSpanMinutes } from './sigame.ts';

describe('timeSpanMinutes', () => {
  it('reads .NET time spans, with and without days', () => {
    expect(timeSpanMinutes('00:42:30')).toBe(42.5);
    expect(Math.round(timeSpanMinutes('180.10:39:41.0312480'))).toBe(259_840);
  });
});
