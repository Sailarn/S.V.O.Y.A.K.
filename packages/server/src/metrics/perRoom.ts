/** What each room and pack has cost since the server started (D-164): the updates sent to
 *  the room's screens, and the media served from each pack — the two things a game spends. */
interface Sent {
  messages: number;
  bytes: number;
}

const sentToRoom = new Map<string, Sent>();
const servedFromPack = new Map<string, number>();

/** One update went to one screen in the room. */
export function noteRoomSent(roomId: string, bytes: number): void {
  const sent = sentToRoom.get(roomId) ?? { messages: 0, bytes: 0 };
  sent.messages += 1;
  sent.bytes += bytes;
  sentToRoom.set(roomId, sent);
}

export function notePackServed(packId: string, bytes: number): void {
  servedFromPack.set(packId, (servedFromPack.get(packId) ?? 0) + bytes);
}

export function sentTo(roomId: string): Sent {
  return sentToRoom.get(roomId) ?? { messages: 0, bytes: 0 };
}

export function servedFrom(packId: string): number {
  return servedFromPack.get(packId) ?? 0;
}

/** Drops what is counted for rooms and packs the server no longer holds. */
export function forgetGone(rooms: Set<string>, packs: Set<string>): void {
  for (const roomId of sentToRoom.keys()) if (!rooms.has(roomId)) sentToRoom.delete(roomId);
  for (const packId of servedFromPack.keys()) if (!packs.has(packId)) servedFromPack.delete(packId);
}
