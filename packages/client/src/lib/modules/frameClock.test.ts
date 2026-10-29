import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAME_CLOCK_SCRIPT } from '@/lib/modules/frameClock';

interface FrameClock {
  freeze: () => void;
  thaw: () => void;
  realNow: () => number;
}

/** The clock run on a window of its own, with the test's fake time underneath. */
function frameWindow() {
  const window: Record<string, unknown> = {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    Date: class extends Date {},
    performance: { now: () => Date.now() },
  };
  const clock = new Function(`return ${FRAME_CLOCK_SCRIPT}`)()(window) as FrameClock;
  return {
    clock,
    setTimeout: window.setTimeout as (callback: () => void, ms: number) => number,
    setInterval: window.setInterval as (callback: () => void, ms: number) => number,
    clearTimeout: window.clearTimeout as (id: number) => void,
    Date: window.Date as DateConstructor,
    performance: window.performance as { now: () => number },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the frame's own clock", () => {
  it('runs a timeout on after a freeze with the time it had left', () => {
    const frame = frameWindow();
    const fired = vi.fn();
    frame.setTimeout(fired, 1000);
    vi.advanceTimersByTime(400);

    frame.clock.freeze();
    vi.advanceTimersByTime(5000);
    const firedWhileFrozen = fired.mock.calls.length;
    frame.clock.thaw();
    vi.advanceTimersByTime(599);
    const firedJustBefore = fired.mock.calls.length;
    vi.advanceTimersByTime(1);

    expect(firedWhileFrozen).toBe(0);
    expect(firedJustBefore).toBe(0);
    expect(fired).toHaveBeenCalledOnce();
  });

  it('holds an interval while frozen and keeps its beat after', () => {
    const frame = frameWindow();
    const ticked = vi.fn();
    frame.setInterval(ticked, 100);
    vi.advanceTimersByTime(250);

    frame.clock.freeze();
    vi.advanceTimersByTime(10_000);
    frame.clock.thaw();
    vi.advanceTimersByTime(50);

    expect(ticked).toHaveBeenCalledTimes(3);
  });

  it('never runs a timeout cleared while frozen', () => {
    const frame = frameWindow();
    const fired = vi.fn();
    const id = frame.setTimeout(fired, 100);

    frame.clock.freeze();
    frame.clearTimeout(id);
    frame.clock.thaw();
    vi.advanceTimersByTime(1000);

    expect(fired).not.toHaveBeenCalled();
  });

  it('stands Date and performance still while frozen and leaves the pause out after', () => {
    const frame = frameWindow();
    const startedAt = frame.Date.now();
    const startedPerformance = frame.performance.now();
    vi.advanceTimersByTime(100);

    frame.clock.freeze();
    vi.advanceTimersByTime(1000);
    const frozenDate = new frame.Date().getTime() - startedAt;
    frame.clock.thaw();
    vi.advanceTimersByTime(50);

    expect(frozenDate).toBe(100);
    expect(frame.Date.now() - startedAt).toBe(150);
    expect(frame.performance.now() - startedPerformance).toBe(150);
    expect(new frame.Date(0).getTime()).toBe(0);
  });

  it("keeps the real time for the game's own clock", () => {
    const frame = frameWindow();
    const startedAt = frame.clock.realNow();

    frame.clock.freeze();
    vi.advanceTimersByTime(1000);

    expect(frame.clock.realNow() - startedAt).toBe(1000);
  });
});
