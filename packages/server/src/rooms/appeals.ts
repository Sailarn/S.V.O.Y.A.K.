import type { Appealable } from '@svoyak/protocol';
import { type AppealTable, appealOptions, verdictLinesOf } from './game/appeal.ts';
import type { RoomRecord } from './room.ts';

/** What an appeal needs to know about the room around the open question (D-151) — read off
 *  `game.open`, since a decided question is no longer `liveQuestion`'s: whether the room plays
 *  with appeals, who is seated and here, whom the host barred, and the verdicts given on it.
 *  Null with no question open. */
export function appealTable(room: RoomRecord): AppealTable | null {
  const open = room.game?.open ?? null;
  if (!open) return null;
  const present = room.members.flatMap((member) =>
    member.role === 'player' && member.connected && member.seat !== null ? [member.seat] : [],
  );
  return {
    on: room.rules.appeals ?? true,
    present,
    barred: room.appealBarred ?? [],
    // Points the host gives for an earlier question meanwhile are no verdict on this one.
    lines: verdictLinesOf(
      room.feed.filter(({ question }) => !question || question === room.questionNoted?.entryId),
      open,
    ),
  };
}

/** Who may appeal right now, for every screen alike. */
export function appealableIn(room: RoomRecord): Appealable | null {
  const open = room.game?.open ?? null;
  const table = appealTable(room);
  return open && table ? appealOptions(open, table) : null;
}
