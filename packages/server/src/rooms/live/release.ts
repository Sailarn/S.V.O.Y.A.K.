import { releaseAway } from '../seatHold.ts';
import { everyRoom } from '../store.ts';
import { commit } from './session.ts';

/** Frees, in every room, the places held past their time (D-107), and tells each room that
 *  changed. */
export function releaseAwayEverywhere(now: number): void {
  for (const room of everyRoom()) {
    if (releaseAway(room, now)) commit(room);
  }
}
