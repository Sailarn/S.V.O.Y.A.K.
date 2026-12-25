import type { LeftSeat, Member, RoomRecord } from './room.ts';

/** A seat a newcomer could sit in: nobody is connected to it. */
interface OpenSeat {
  seat: number;
  /** Whose it still is, while they are away. */
  away: Member | null;
  /** Who sat in it last, once it was freed. */
  left: LeftSeat | null;
  /** The name whoever comes back to it would have. */
  name: string | null;
  /** Since when nobody has been in it. */
  since: number;
}

function openSeats(room: RoomRecord): OpenSeat[] {
  const holders = new Map(room.members.map((member) => [member.seat, member]));
  return Array.from({ length: room.seats }, (_, index) => index + 1)
    .filter((seat) => !holders.get(seat)?.connected)
    .map((seat) => {
      const away = holders.get(seat) ?? null;
      const left = away ? null : (room.left?.[seat] ?? null);
      return {
        seat,
        away,
        left,
        name: away?.name ?? left?.name ?? room.bound[seat] ?? null,
        since: away?.awaySince ?? left?.at ?? 0,
      };
    });
}

function longestEmpty(seats: OpenSeat[]): OpenSeat | undefined {
  return seats.toSorted((one, other) => one.since - other.since)[0];
}

/** The seat a newcomer is given (D-233), and who holds it while away, if anybody. A seat keeps
 *  its score and statistics for whoever sits in it, so people come back to their own: first the
 *  one this device sat in last, then one under their name. Anybody else gets a seat nobody has
 *  had, then the one left longest ago, and only then one whose player may still be back. */
export function seatFor(
  room: RoomRecord,
  name: string,
  formerToken?: string,
): { seat: number; away: Member | null } | null {
  const open = openSeats(room);
  const free = open.filter((seat) => !seat.away);
  const given =
    open.find((seat) => formerToken !== undefined && seat.left?.token === formerToken) ??
    open.find((seat) => seat.name === name) ??
    free.find((seat) => seat.name === null) ??
    longestEmpty(free) ??
    longestEmpty(open);
  return given ? { seat: given.seat, away: given.away } : null;
}
