import { MAX_SEATS, MIN_SEATS } from '@svoyak/protocol';
import { note, type RoomRecord } from './room.ts';
import { shiftScoreLines } from './scoreLines.ts';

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
  // Somebody sits there now; whoever left it is no longer who it shows.
  delete room.left?.[to];
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'seatsChanged',
    detail: { kind: 'seats', subject: moving.name, other: displaced?.name ?? null, from, to },
  });
  return displaced ? [moving.token, displaced.token] : [moving.token];
}

/** The host adds an empty seat at the end of the table, as in SIGame: no score, nobody's
 *  name, free for anyone to take. Refused once the room has the most seats it can. */
export function addSeat(room: RoomRecord, hostName: string): boolean {
  if (room.seats >= MAX_SEATS) return false;
  room.seats += 1;
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'seatAdded',
    detail: { kind: 'seat', seat: room.seats, subject: null },
  });
  return true;
}

/** A record keyed by seat with `removed` gone and every seat after it one lower. */
function closedUp<Value>(bySeat: Record<number, Value>, removed: number): Record<number, Value> {
  const next: Record<number, Value> = {};
  for (const [key, value] of Object.entries(bySeat)) {
    const seat = Number(key);
    if (seat < removed) next[seat] = value;
    if (seat > removed) next[seat - 1] = value;
  }
  return next;
}

/** The host takes seat `seat` away, as in SIGame: its score, bound name and statistics go,
 *  whoever sat in it is sent out, and every seat after it moves down by one with all it holds.
 *  A turn to pick that was the removed seat's passes to the lowest seat somebody holds.
 *  Hands back who was sent out and who moved, so each can be told. Refused with a question
 *  open or once the final has begun (seats are held inside both), below the fewest seats a
 *  room has, or for a seat the room lacks. */
export function removeSeat(
  room: RoomRecord,
  seat: number,
  hostName: string,
): { sentOut: string | null; moved: string[] } | null {
  const game = room.game;
  if (game?.open || game?.final || room.seats <= MIN_SEATS) return null;
  if (seat < 1 || seat > room.seats) return null;

  const occupant = room.members.find((member) => member.seat === seat) ?? null;
  room.members = room.members.filter((member) => member !== occupant);
  const moved = room.members.filter((member) => member.seat !== null && member.seat > seat);
  for (const member of moved) member.seat = (member.seat ?? 0) - 1;
  room.scores = closedUp(room.scores, seat);
  room.bound = closedUp(room.bound, seat);
  if (room.left) room.left = closedUp(room.left, seat);
  for (const round of Object.values(room.stats)) {
    round.tallies = closedUp(round.tallies, seat);
    if (round.scoresAfter) round.scoresAfter = closedUp(round.scoresAfter, seat);
  }
  shiftScoreLines(room, seat);
  room.seats -= 1;

  if (game && game.pickerSeat !== null) {
    if (game.pickerSeat > seat) game.pickerSeat -= 1;
    else if (game.pickerSeat === seat) {
      const held = room.members.flatMap((member) => (member.seat === null ? [] : [member.seat]));
      game.pickerSeat = held.length > 0 ? Math.min(...held) : null;
      // The new picker's clock starts afresh (D-75).
      game.pickDeadline = null;
    }
  }

  note(room, {
    kind: 'event',
    who: hostName,
    event: 'seatRemoved',
    detail: { kind: 'seat', seat, subject: occupant?.name ?? null },
  });
  return { sentOut: occupant?.token ?? null, moved: moved.map((member) => member.token) };
}
