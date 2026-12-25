import { placeEmptyStakes, placeForcedOpening } from '../game/forcedMoves.ts';
import { clockNow } from '../game/pause.ts';
import { showQuestion } from '../game/pick.ts';
import type { RoomRecord } from '../room.ts';

/** Moves the room on from the picked cell's theme and price to the question itself (D-77),
 *  the bids and stakes nobody has a choice about already made. */
export function showQuestionIn(room: RoomRecord): boolean {
  const { game } = room;
  if (!game || !showQuestion(game, clockNow(game))) return false;
  placeForcedOpening(game, room.scores, clockNow(game));
  placeEmptyStakes(game, room.scores);
  return true;
}
