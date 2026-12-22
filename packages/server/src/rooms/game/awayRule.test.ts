import { describe, expect, it } from 'vitest';
import { lockOnReturn, passDueAt } from './awayRule.ts';

const THINK_MS = 20_000;
const GRACE = { graceMs: 5_000 };

describe('passDueAt', () => {
  it('is halfway through the think time for a player gone since before it', () => {
    const open = { thinkDeadline: 120_000, pausedAt: null };

    const due = passDueAt(open, THINK_MS, { since: 100_000, ...GRACE });

    expect(due).toBe(110_000);
  });

  it('waits out the grace for a player who left just before halfway', () => {
    const open = { thinkDeadline: 120_000, pausedAt: null };

    const due = passDueAt(open, THINK_MS, { since: 109_000, ...GRACE });

    expect(due).toBe(114_000);
  });

  it('is not due before the buzzers open', () => {
    expect(
      passDueAt({ thinkDeadline: null, pausedAt: null }, THINK_MS, { since: 0, ...GRACE }),
    ).toBe(null);
  });

  it('is not due while the clock stands still short of halfway', () => {
    const open = { thinkDeadline: 120_000, pausedAt: 105_000 };

    expect(passDueAt(open, THINK_MS, { since: 100_000, ...GRACE })).toBe(null);
  });
});

describe('lockOnReturn', () => {
  it('holds the buzzer for the false-start time and marks it as a return', () => {
    const open: { falseStartUntil: Record<number, number>; backUntil?: Record<number, number> } = {
      falseStartUntil: {},
    };

    lockOnReturn(open, 2, { ms: 3_000, now: 50_000 });

    expect(open.falseStartUntil[2]).toBe(53_000);
    expect(open.backUntil).toEqual({ 2: 53_000 });
  });

  it('keeps a longer lock already running', () => {
    const open: { falseStartUntil: Record<number, number>; backUntil?: Record<number, number> } = {
      falseStartUntil: { 2: 60_000 },
    };

    lockOnReturn(open, 2, { ms: 3_000, now: 50_000 });

    expect(open.falseStartUntil[2]).toBe(60_000);
    expect(open.backUntil).toBeUndefined();
  });
});
