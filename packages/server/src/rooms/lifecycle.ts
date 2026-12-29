import type { Pack } from '@svoyak/siq';
import { startGameRecord } from './game/record.ts';
import { type RoomRecord, takenSeats } from './room.ts';
import { closeScoreLines } from './scoreLines.ts';

/** A room's game from its start to a restart: seats bound, the board built from the pack,
 *  and all of it undone when the host starts over. */

/** «Готовий» means ready for what comes next — the start, or the next round (D-92) — so it
 *  is cleared once that has come. */
export function clearReady(room: RoomRecord): void {
  for (const member of room.members) member.ready = false;
}

/** Binds every seated player's nickname to their seat, once, when play begins (D-28). */
export function startGame(room: RoomRecord): void {
  if (room.startedAt !== null) return;
  clearReady(room);
  for (const member of room.members) {
    if (member.seat === null) continue;
    room.bound[member.seat] ??= member.name;
    room.scores[member.seat] ??= 0;
  }
  room.startedAt = Date.now();
}

/** Undoes `startGame` and `beginPlay` (D-91): the room is back in its lobby, with the pack,
 *  the rules — mid-game changes included — and everyone in their seat as they are now.
 *  The seats' bound names, the scores and the board are gone. */
export function restartGame(room: RoomRecord): void {
  room.startedAt = null;
  room.endedAt = null;
  room.bound = {};
  room.scores = {};
  delete room.left;
  room.game = null;
  room.stats = {};
  delete room.unscoredNoted;
  delete room.questionNoted;
  closeScoreLines(room);
}

/** Builds the board from the pack the moment play begins. Separate from `startGame`
 *  because reading a pack off disk is asynchronous and binding seats is not — the caller
 *  awaits the pack, then calls both. Idempotent, like `startGame`. */
export function beginPlay(room: RoomRecord, pack: Pack): void {
  if (room.game !== null) return;
  room.game = startGameRecord(pack, [...takenSeats(room)], {
    turnTaking: room.rules.gameMode === 'turns',
    fallingPrice: room.rules.fallingPrice === true,
  });
}
