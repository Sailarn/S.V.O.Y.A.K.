import { everyRoom } from '../rooms/store.ts';

/** What each game spends — the updates sent to its screens and the media served to them —
 *  counted here as it happens and written to the history once a minute (D-165), so a
 *  restart loses a minute at most. */
export interface GameSpend {
  updates: number;
  updateBytes: number;
  mediaBytes: number;
}

const pending = new Map<string, GameSpend>();

function spendOf(roomId: string): GameSpend {
  const spend = pending.get(roomId) ?? { updates: 0, updateBytes: 0, mediaBytes: 0 };
  pending.set(roomId, spend);
  return spend;
}

/** One update went to one screen in the room. */
export function noteRoomSent(roomId: string, bytes: number): void {
  const spend = spendOf(roomId);
  spend.updates += 1;
  spend.updateBytes += bytes;
}

/** Media went out from a pack: shared among the games playing it, which is as close as the
 *  server can tell whose screen asked. */
export function notePackServed(packId: string, bytes: number): void {
  const playing = everyRoom().filter((room) => room.packId === packId && room.endedAt === null);
  for (const room of playing) spendOf(room.roomId).mediaBytes += bytes / playing.length;
}

/** What is counted but not yet written, without taking it. */
export function pendingSpend(roomId: string): GameSpend {
  return pending.get(roomId) ?? { updates: 0, updateBytes: 0, mediaBytes: 0 };
}

/** Everything counted since the last time, handed over and forgotten here. */
export function takeSpend(): Map<string, GameSpend> {
  const taken = new Map(pending);
  pending.clear();
  return taken;
}
