import type { FromModule } from '@svoyak/protocol';

type TimerAction = Extract<FromModule, { t: 'timer' }>['action'];

interface Timer {
  remainingMs: number;
  runningSince: number | null;
  handle: ReturnType<typeof setTimeout> | null;
}

/** The module's named timers, run by the table: each change is told to every copy, and the
 *  brain hears when one runs out. */
export class TableTimers {
  private readonly timers = new Map<string, Timer>();

  constructor(
    private readonly now: () => number,
    private readonly events: {
      changed: (name: string, remainingMs: number, running: boolean) => void;
      ranOut: (name: string) => void;
    },
  ) {}

  act(action: TimerAction, name: string, ms: number): void {
    const existing = this.timers.get(name);
    if (existing?.handle) clearTimeout(existing.handle);
    if (action === 'stop') {
      this.timers.delete(name);
      return;
    }
    const now = this.now();
    const remainingMs = action === 'start' ? ms : existing ? Math.max(0, this.left(existing)) : 0;
    const running = action !== 'pause';
    const timer: Timer = { remainingMs, runningSince: running ? now : null, handle: null };
    if (running) {
      timer.handle = setTimeout(() => {
        // It stays at 0, as the game's own server keeps it (D-200).
        this.timers.set(name, { remainingMs: 0, runningSince: null, handle: null });
        this.events.changed(name, 0, false);
        this.events.ranOut(name);
      }, remainingMs);
    }
    this.timers.set(name, timer);
    this.events.changed(name, remainingMs, running);
  }

  stopAll(): void {
    for (const timer of this.timers.values()) if (timer.handle) clearTimeout(timer.handle);
    this.timers.clear();
  }

  private left(timer: Timer): number {
    return timer.runningSince === null
      ? timer.remainingMs
      : timer.remainingMs - (this.now() - timer.runningSince);
  }
}
