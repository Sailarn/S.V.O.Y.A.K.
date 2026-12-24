import { type FeedDetail, type FeedEntry, PLAYER_COLORS } from '@svoyak/protocol';
import type { Member, RoomRecord } from './room.ts';

/** A player's colour, given the first time it is asked for: the first one nobody in the room
 *  has. There are as many as a room has seats, so one is always free. */
export function colorOf(room: Pick<RoomRecord, 'members'>, player: Member): number {
  if (player.color === undefined) {
    const taken = new Set(room.members.map((member) => member.color));
    const free = Array.from({ length: PLAYER_COLORS }, (_, color) => color).find(
      (color) => !taken.has(color),
    );
    player.color = free ?? 0;
  }
  return player.color;
}

/** Everybody an event's detail names. */
function namedIn(detail: FeedDetail | undefined): (string | null | undefined)[] {
  if (!detail) return [];
  if (detail.kind === 'unscored') return [detail.holder, ...detail.passed, detail.awarded];
  if (detail.kind === 'renamed') return [detail.to];
  if (detail.kind === 'seats') return [detail.subject, detail.other];
  return 'subject' in detail ? [detail.subject] : [];
}

/** The colours a line keeps for the players it names; one that brings its own keeps those. */
export function colorsOf(
  room: Pick<RoomRecord, 'members'>,
  entry: Pick<FeedEntry, 'who' | 'detail' | 'colors'>,
): Pick<FeedEntry, 'colors'> {
  if (entry.colors) return { colors: entry.colors };
  const names = new Set([entry.who, ...namedIn(entry.detail)]);
  const players = room.members.filter(
    (member) => member.role === 'player' && names.has(member.name),
  );
  if (players.length === 0) return {};
  return {
    colors: Object.fromEntries(players.map((player) => [player.name, colorOf(room, player)])),
  };
}
