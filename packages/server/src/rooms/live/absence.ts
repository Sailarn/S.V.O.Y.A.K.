import { note, type RoomRecord } from '../room.ts';
import { commit } from './session.ts';

/** How long somebody is gone before the feed says so (D-239): a page opening its connection
 *  again is no news. */
export const ABSENCE_NOTED_MS = 5_000;

/** Writes that somebody has dropped, once they have been gone long enough. The line becomes
 *  «was away» when they are back (`noteReturn`). */
export function noteAbsence(room: RoomRecord, token: string): void {
  const since = room.members.find((member) => member.token === token)?.awaySince;
  if (since === undefined) return;

  setTimeout(() => {
    const member = room.members.find((entry) => entry.token === token);
    if (member?.awaySince !== since) return;
    member.awayLine = note(room, { kind: 'event', who: member.name, event: 'away' });
    commit(room);
  }, ABSENCE_NOTED_MS).unref();
}
