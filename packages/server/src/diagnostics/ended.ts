import type { RoomRecord } from '../rooms/room.ts';
import type { RoomLogs } from './writer.ts';

/** How long a room's log goes on after its game ends: long enough for the last state and the
 *  end screen's traffic, short of the hours a host's tab may stay open on the scores. */
export const AFTER_END_MS = 60_000;

/** The room logs, falling silent for a room a minute after its game has ended. */
export function untilGameEnds(
  logs: RoomLogs,
  roomOf: (roomId: string) => RoomRecord | undefined,
  now: () => number = Date.now,
): RoomLogs {
  return {
    note: (roomId, entry) => {
      const endedAt = roomOf(roomId)?.endedAt ?? null;
      if (endedAt !== null && now() - endedAt > AFTER_END_MS) return;
      logs.note(roomId, entry);
    },
    stop: logs.stop,
  };
}
