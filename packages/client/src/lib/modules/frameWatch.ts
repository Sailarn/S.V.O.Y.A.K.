// A module that hangs (D-154): a page stuck in a loop. Chrome runs a sandboxed frame in a
// process of its own, so the game outlives it, sees it stop answering, and switches it off.
// Safari hangs with it; what is left there is the reload — and a mark, kept for this tab,
// that the module was running when the page went, so it isn't started straight back into
// the same hang.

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

/** Whether a frame last heard from at `heardAt` has hung by `now`. */
export function hasHung(heardAt: number, now: number): boolean {
  return now - heardAt > SILENT_MS;
}
