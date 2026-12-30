import type { RoomView, SeatView } from '@svoyak/protocol';
import { gameViewOf } from './game/record.ts';
import { colorOf } from './playerColors.ts';
import { holderOf, type Member, phaseOf, type RoomRecord } from './room.ts';

/** The room as everyone in it sees it; `viewFor` narrows it to one viewer. */

function seatViews(room: RoomRecord): SeatView[] {
  return room.members
    .filter((member): member is Member & { seat: number } => member.seat !== null)
    .sort((left, right) => left.seat - right.seat)
    .map((member) => {
      const bound = room.bound[member.seat] ?? null;
      return {
        seat: member.seat,
        name: member.name,
        pic: member.pic,
        color: colorOf(room, member),
        score: room.scores[member.seat] ?? 0,
        away: !member.connected,
        hidden: member.connected && member.hiddenSince !== undefined,
        // Both names are shown when they differ, and the host decides what to do (D-28).
        boundName: bound !== null && bound !== member.name ? bound : null,
        ready: member.ready,
      };
    });
}

/** A seat with nobody in it, drawn as whoever is gone from it. */
function goneSeat(
  room: RoomRecord,
  seat: number,
  person: { name: string; pic: string | null; color?: number },
): SeatView {
  return {
    seat,
    ...person,
    score: room.scores[seat] ?? 0,
    away: true,
    hidden: false,
    boundName: null,
    ready: false,
  };
}

/** The cards of seats left during a game (D-233): apart from the seats themselves, since for
 *  the game nobody is in them. */
function leftSeats(room: RoomRecord): SeatView[] {
  if (phaseOf(room) !== 'playing') return [];
  return Object.entries(room.left ?? {})
    .filter(([, left]) => !left.sentOut)
    .map(([seat, { name, pic, color }]) =>
      goneSeat(room, Number(seat), { name, pic, ...(color === undefined ? {} : { color }) }),
    );
}

/** A finished game's seats whose players have gone: they keep their place in the standings,
 *  under the name they played with, as an empty seat — the end screen is the game's record. */
function goneSeats(room: RoomRecord, shown: SeatView[]): SeatView[] {
  if (room.endedAt === null) return [];
  const seated = new Set(shown.map((seat) => seat.seat));
  return Object.entries(room.bound)
    .map(([seat, name]) => ({ seat: Number(seat), name }))
    .filter(({ seat }) => !seated.has(seat))
    .map(({ seat, name }) => goneSeat(room, seat, { name, pic: room.left?.[seat]?.pic ?? null }));
}

/** Everyone seated, and in a finished game the seats of those who left. */
function standingSeats(room: RoomRecord): SeatView[] {
  const shown = seatViews(room);
  return [...shown, ...goneSeats(room, shown)].sort((left, right) => left.seat - right.seat);
}

export function viewOf(room: RoomRecord): RoomView {
  const host = holderOf(room, 'host');
  return {
    roomId: room.roomId,
    name: room.name,
    pin: room.pin,
    packId: room.packId,
    packName: room.packName,
    rules: room.rules,
    seatCount: room.seats,
    seats: standingSeats(room),
    leftSeats: leftSeats(room),
    host: host ? { name: host.name, pic: host.pic } : null,
    watchers: room.members.filter((member) => member.role === 'watcher' && member.connected).length,
    phase: phaseOf(room),
    startedAt: room.startedAt,
    feed: room.feed ?? [],
    game: room.game ? gameViewOf(room.game) : null,
    stats: room.stats ?? {},
    shareShown: room.shareShown ?? false,
    listed: room.listed,
    voiceLink: room.voiceLink,
    appealBarred: room.appealBarred ?? [],
  };
}
