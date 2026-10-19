import { note, type RoomRecord } from './room.ts';

/** A person in the room changes their name or picture mid-game. Their seat keeps the name it
 *  began the game with alongside the new one until the host accepts it (D-28). Refuses
 *  somebody not in the room, and a change that changes nothing. */
export function updateProfile(
  room: RoomRecord,
  token: string,
  profile: { name: string; pic: string | null },
): boolean {
  const member = room.members.find((each) => each.token === token);
  if (!member || (member.name === profile.name && member.pic === profile.pic)) return false;
  member.name = profile.name;
  member.pic = profile.pic;
  return true;
}

/** The host takes the name a seat's player goes by now as the seat's own (D-28), and the
 *  feed says who it was and who it is. Refuses a seat nobody sits in, and one whose name
 *  never changed. */
export function acceptName(room: RoomRecord, seat: number, hostName: string): boolean {
  const occupant = room.members.find((member) => member.seat === seat);
  const from = room.bound[seat];
  if (!occupant || from === undefined || from === occupant.name) return false;
  room.bound[seat] = occupant.name;
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'nameAccepted',
    detail: { kind: 'renamed', seat, from, to: occupant.name },
  });
  return true;
}
