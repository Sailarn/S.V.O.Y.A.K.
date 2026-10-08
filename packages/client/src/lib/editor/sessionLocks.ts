/** Which working copies a live browser tab holds. Each open pack holds a Web Lock named
 *  after its copy until it closes; a starting editor leaves held copies alone, so two tabs
 *  of the editor never clear each other's work. */
export interface SessionLocks {
  /** Holds the copy's lock; call the result to let it go. */
  hold(id: string): () => void;
  held(): Promise<string[]>;
}

const PREFIX = 'svoyak-editor-copy:';

export const sessionLocks: SessionLocks = {
  hold: (id) => {
    let release: () => void = () => undefined;
    const holding = new Promise<void>((resolve) => {
      release = resolve;
    });
    void navigator.locks?.request(`${PREFIX}${id}`, () => holding);
    return release;
  },
  held: async () => {
    const state = await navigator.locks?.query();
    return (state?.held ?? []).flatMap((lock) =>
      lock.name?.startsWith(PREFIX) ? [lock.name.slice(PREFIX.length)] : [],
    );
  },
};
