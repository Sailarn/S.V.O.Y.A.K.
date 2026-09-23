import { note, type RoomRecord } from './room.ts';

/** The host puts people back where they belong (D-64): whoever sits in seat `from` moves
 *  to seat `to`, and whoever sat there — if anybody — moves the other way. People move;
 *  seats never do: every score and every nickname bound at the start stays with its seat,
 *  and so does a seat's part in a question already under way. Hands back the tokens of
 *  everyone who moved, so each of them can be told their new seat. Refuses an empty seat
 *  to move from, a seat the room does not have, and moving a seat onto itself. */
export function moveSeat(
  room: RoomRecord,
  seats: { from: number; to: number },
  hostName: string,
): string[] | null {
  const { from, to } = seats;
  const inRange = (seat: number) => seat >= 1 && seat <= room.seats;
  if (from === to || !inRange(from) || !inRange(to)) return null;

  const moving = room.members.find((member) => member.seat === from);
  if (!moving) return null;
  const displaced = room.members.find((member) => member.seat === to);

  moving.seat = to;
  if (displaced) displaced.seat = from;
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'seatsChanged',
    detail: { kind: 'seats', subject: moving.name, other: displaced?.name ?? null, from, to },
  });
  return displaced ? [moving.token, displaced.token] : [moving.token];
}
