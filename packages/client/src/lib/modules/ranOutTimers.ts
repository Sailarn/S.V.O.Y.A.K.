import type { ModuleTimer } from '@svoyak/protocol';

/** Whether a module's timer has run out: the game keeps one at 0, stopped, until the brain
 *  starts or stops it again (D-200). */
function ranOut(timer: ModuleTimer): boolean {
  return timer.remainingMs === 0 && timer.runningSince === null;
}

/** Which of the module's run-out timers this brain's frame has been told of. The server says it
 *  once, and a frame that was away then — a hidden tab, a reload — would never hear it: the
 *  cell's own timers say it again, and this keeps either from saying it twice. */
export class RanOutTimers {
  private told = new Set<string>();

  /** A new frame: it has been told of nothing yet. */
  forget(): void {
    this.told = new Set();
  }

  /** The timers that ran out and this frame has not been told of; one that runs again may be
   *  told of again once it runs out. */
  untold(timers: Record<string, ModuleTimer>): string[] {
    for (const name of this.told) {
      const timer = timers[name];
      if (!timer || !ranOut(timer)) this.told.delete(name);
    }
    return Object.entries(timers)
      .filter(([name, timer]) => ranOut(timer) && this.claim(name))
      .map(([name]) => name);
  }

  /** Marks `name` told; false when it already was. */
  claim(name: string): boolean {
    if (this.told.has(name)) return false;
    this.told.add(name);
    return true;
  }
}
