import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type AdminGameDetail, RoomGone } from '@svoyak/protocol';
import { summarize } from '../diagnostics/summary.ts';
import { roomLogDir } from '../diagnostics/writer.ts';
import { gameRow } from '../metrics/gameHistory.ts';
import { gamePlaces } from '../metrics/placeHistory.ts';
import { closeRoom } from '../rooms/live/membership.ts';
import { everyRoom, roomById } from '../rooms/store.ts';

/** What the admin does with games (D-165): reads one back, closes one, closes the empty. */

/** A game's whole diagnostics log, as written (D-207) — null when there is none: the server
 *  writes one only with diagnostics on, and deletes it with the room. */
export function gameLog(roomId: string): string | null {
  try {
    return readFileSync(join(roomLogDir(), `${roomId}.jsonl`), 'utf8');
  } catch {
    return null;
  }
}

export function gameDetail(roomId: string): AdminGameDetail {
  const log = gameLog(roomId);
  return {
    game: gameRow(roomId),
    live: roomById(roomId) !== undefined,
    log: log ? summarize(log) : null,
    places: gamePlaces(roomId),
  };
}

/** Closes the game, as its host would; false when it is already gone. */
export function closeGame(roomId: string): boolean {
  if (!roomById(roomId)) return false;
  closeRoom(roomId, RoomGone.owner);
  return true;
}

/** Closes every game nobody is connected to; says how many. */
export function closeEmptyGames(): number {
  const empty = everyRoom().filter((room) => !room.members.some((member) => member.connected));
  for (const room of empty) closeRoom(room.roomId, RoomGone.owner);
  return empty.length;
}
