import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { whenServerTimeReached } from '@/lib/useServerTimeReached';

vi.mock('@/net/connection', () => ({ serverNow: () => Date.now() }));

describe('whenServerTimeReached', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('calls back once the clock reaches the time', () => {
    const reached = vi.fn();

    whenServerTimeReached(1_000, reached);
    vi.advanceTimersByTime(999);
    const before = reached.mock.calls.length;
    vi.advanceTimersByTime(1);

    expect(before).toBe(0);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  it('waits again when its timer fires before the clock reads the time', () => {
    let offset = 0;
    const reached = vi.fn();
    whenServerTimeReached(1_000, reached, () => Date.now() + offset);

    offset = -50;
    vi.advanceTimersByTime(1_000);
    const early = reached.mock.calls.length;
    vi.advanceTimersByTime(50);

    expect(early).toBe(0);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  it('calls back at once for a time already past, and a cancel stops a wait', () => {
    const past = vi.fn();
    const cancelled = vi.fn();

    whenServerTimeReached(0, past);
    whenServerTimeReached(500, cancelled)();
    vi.advanceTimersByTime(1_000);

    expect(past).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
  });
});
