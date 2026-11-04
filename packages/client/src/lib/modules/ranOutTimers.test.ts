import { describe, expect, it } from 'vitest';
import { RanOutTimers } from '@/lib/modules/ranOutTimers';

const RAN_OUT = { remainingMs: 0, runningSince: null };
const RUNNING = { remainingMs: 5000, runningSince: 1 };

describe('RanOutTimers', () => {
  it('tells of a timer that ran out once, however often the timers come', () => {
    const timers = new RanOutTimers();

    const first = timers.untold({ set: RAN_OUT, clip: RUNNING });
    const again = timers.untold({ set: RAN_OUT, clip: RUNNING });

    expect(first).toEqual(['set']);
    expect(again).toEqual([]);
  });

  it('does not tell again what the server already said', () => {
    const timers = new RanOutTimers();

    const heard = timers.claim('set');
    const untold = timers.untold({ set: RAN_OUT });

    expect(heard).toBe(true);
    expect(untold).toEqual([]);
  });

  it('tells again once the timer has run again, and to a new frame', () => {
    const timers = new RanOutTimers();
    timers.untold({ set: RAN_OUT });

    timers.untold({ set: RUNNING });
    const afterRunning = timers.untold({ set: RAN_OUT });
    timers.forget();
    const newFrame = timers.untold({ set: RAN_OUT });

    expect(afterRunning).toEqual(['set']);
    expect(newFrame).toEqual(['set']);
  });
});
