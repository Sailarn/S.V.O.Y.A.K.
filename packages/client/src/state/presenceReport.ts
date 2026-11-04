import type { StoreApi, UseBoundStore } from 'zustand';
import { connection } from '@/net/connection';
import type { RoomState } from '@/state/room';

/** Tells the server when a player's app goes to the background and when it is back (D-195):
 *  a player looking at another app isn't in the game, and passes on an open question. A phone
 *  that freezes the page before the word is out drops its socket instead, which says the same. */
export function reportPresence(store: UseBoundStore<StoreApi<RoomState>>): void {
  if (typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', () => {
    const { status, role } = store.getState();
    if (status !== 'in' || role !== 'player') return;
    connection.send({ t: 'presence', hidden: document.visibilityState === 'hidden' });
  });
}
