// A module that hangs (D-154): a page stuck in a loop — or one that only starves it, busy
// all the time without ever stopping (mining, say), where the frame shares the page's
// thread (Safari, most phones): the game's own clock falls behind, tick after tick. Chrome runs a sandboxed frame in a
// process of its own, so the game outlives it, sees it stop answering, and switches it off.
// Safari hangs with it; what is left there is the reload — and a mark, kept for this tab,
// that the module was running when the page went, so it isn't started straight back into
// the same hang. A page that goes as it should clears the mark on its way out; a hung one
// can't, so only a hang leaves it.

/** How often the game asks the frame whether its page still runs. */
export const PING_MS = 2_000;
/** How long a frame may go without answering before it counts as hung. */
export const SILENT_MS = 6_000;

const RUNNING_KEY = 'svoyak.moduleRunning';
const NO_STORAGE: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

/** This tab's own storage, or none where the browser denies it. */
export function tabStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    return window.sessionStorage;
  } catch {
    return NO_STORAGE;
  }
}

/** One module cell of one game, for the mark. */
export function cellMark(roomId: string, place: readonly number[]): string {
  return `${roomId}/${place.join('/')}`;
}

/** Whether this tab was running `cell`'s module when its page last went. */
export function wasRunning(storage: Pick<Storage, 'getItem'>, cell: string): boolean {
  try {
    return storage.getItem(RUNNING_KEY) === cell;
  } catch {
    return false;
  }
}

/** Marks `cell`'s module as running in this tab — or, with null, as no longer running. */
export function markRunning(storage: Pick<Storage, 'setItem' | 'removeItem'>, cell: string | null) {
  try {
    if (cell === null) storage.removeItem(RUNNING_KEY);
    else storage.setItem(RUNNING_KEY, cell);
  } catch {
    // Without storage a reload starts the module again, as it would anyway.
  }
}

/** How late a tick of the game's own clock may run before it counts against the module. */
export const LATE_MS = 1_000;
/** How many late ticks in a row mean the module is starving the page. */
const LATE_TICKS = 3;

/** The late ticks in a row, after one that came at `now` when it was due at `due`. A page
 *  out of sight is slowed by the browser itself, so it counts for nothing. */
export function lateTicks(count: number, tick: { due: number; now: number; hidden: boolean }) {
  if (tick.hidden) return 0;
  return tick.now - tick.due > LATE_MS ? count + 1 : 0;
}

/** Whether a module has kept the page's own clock behind long enough to be switched off. */
export function isStarving(lateCount: number): boolean {
  return lateCount >= LATE_TICKS;
}

/** Whether a frame last heard from at `heardAt` has hung by `now`. */
export function hasHung(heardAt: number, now: number): boolean {
  return now - heardAt > SILENT_MS;
}
