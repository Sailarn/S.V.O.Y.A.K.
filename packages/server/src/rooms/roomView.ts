import type { RoomView, SeatView } from '@svoyak/protocol';
import { gameViewOf } from './game/record.ts';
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
        score: room.scores[member.seat] ?? 0,
        away: !member.connected,
        // Both names are shown when they differ, and the host decides what to do (D-28).
        boundName: bound !== null && bound !== member.name ? bound : null,
        ready: member.ready,
      };
    });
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
    seats: seatViews(room),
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
