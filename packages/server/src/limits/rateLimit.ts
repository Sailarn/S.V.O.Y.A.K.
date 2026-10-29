import { type LimitName, limitOf } from './settings.ts';

interface Window {
  startedAt: number;
  count: number;
}

/** Counts what each key — an address, a connection — does in a fixed window of time, and
 *  says no once the window's allowance is spent. The allowance is read from its setting on
 *  every call, so a changed setting applies at once. */
export class RateLimit {
  private readonly windows = new Map<string, Window>();
  private sweptAt = 0;

  constructor(
    private readonly setting: LimitName,
    private readonly windowMs: number,
  ) {}

  /** Counts one more for `key`; whether it is still within the allowance. */
  take(key: string, now = Date.now()): boolean {
    if (!this.has(key, now)) return false;

    this.spend(key, 1, now);
    return true;
  }

  /** Counts `amount` more for `key` without asking: what is known only once it is done, as
   *  the megabytes a download came to. */
  spend(key: string, amount: number, now = Date.now()): void {
    this.forgetEnded(now);
    const current = this.windows.get(key);
    const window =
      current && now - current.startedAt < this.windowMs ? current : { startedAt: now, count: 0 };
    window.count += amount;
    this.windows.set(key, window);
  }

  /** Whether `key` has any of its allowance left, without spending it. */
  has(key: string, now = Date.now()): boolean {
    const current = this.windows.get(key);
    if (!current || now - current.startedAt >= this.windowMs) return true;
    return current.count < limitOf(this.setting);
  }

  /** Windows that have run out are dropped, at most once a window, so the map holds only
   *  who has been active lately. */
  private forgetEnded(now: number): void {
    if (now - this.sweptAt < this.windowMs) return;
    this.sweptAt = now;
    for (const [key, window] of this.windows) {
      if (now - window.startedAt >= this.windowMs) this.windows.delete(key);
    }
  }
}
