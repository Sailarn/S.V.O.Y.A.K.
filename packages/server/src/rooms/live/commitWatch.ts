import type { RoomRecord } from '../room.ts';

type CommitListener = (room: RoomRecord) => void;

const listeners = new Set<CommitListener>();

/** Hears every saved change of every room, after the screens were told (D-207): for the
 *  diagnostics log to follow the game step by step. Hands back what stops it. */
export function watchCommits(listener: CommitListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tells whoever watches about a saved change. A watcher can never get in the game's way. */
export function tellCommitted(room: RoomRecord): void {
  for (const listener of listeners) {
    try {
      listener(room);
    } catch {
      // A watcher's trouble is its own.
    }
  }
}
