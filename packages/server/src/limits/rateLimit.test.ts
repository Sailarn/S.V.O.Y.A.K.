import { afterEach, describe, expect, it } from 'vitest';
import { RateLimit } from './rateLimit.ts';

const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);

afterEach(() => {
  delete process.env.SVOYAK_ROOMS_PER_HOUR;
});

function spend(limit: RateLimit, key: string, times: number, at = NOW): boolean[] {
  return Array.from({ length: times }, () => limit.take(key, at));
}

describe('RateLimit', () => {
  it('allows the setting’s number in a window and refuses the next', () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = '3';
    const limit = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);

    expect(spend(limit, 'a', 4)).toEqual([true, true, true, false]);
  });

  it('counts each key on its own', () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = '1';
    const limit = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);
    limit.take('a', NOW);

    expect(limit.take('b', NOW)).toBe(true);
  });

  it('allows again once the window is over', () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = '1';
    const limit = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);
    limit.take('a', NOW);

    expect([limit.take('a', NOW + HOUR_MS - 1), limit.take('a', NOW + HOUR_MS)]).toEqual([
      false,
      true,
    ]);
  });

  it('never refuses when the setting is 0', () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = '0';
    const limit = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);

    expect(spend(limit, 'a', 500).every(Boolean)).toBe(true);
  });

  it('falls back to the default for a setting that is not a number', () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = 'lots';
    const limit = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);

    expect(spend(limit, 'a', 11).filter(Boolean)).toHaveLength(10);
  });

  it('counts an amount spent once it is known, and refuses once it passes the allowance', () => {
    process.env.SVOYAK_ROOMS_PER_HOUR = '100';
    const limit = new RateLimit('SVOYAK_ROOMS_PER_HOUR', HOUR_MS);

    limit.spend('a', 60, NOW);
    const before = limit.has('a', NOW);
    limit.spend('a', 45, NOW);

    expect([before, limit.has('a', NOW), limit.has('b', NOW)]).toEqual([true, false, true]);
  });
});
