import { gameEnded, roundFinished } from '../game/rounds.ts';
import { startRoundEnd } from '../game/show.ts';
import type { RoomRecord } from '../room.ts';
import { closeRoundStats } from '../stats.ts';

/** Once the round on the board has nothing left to play, whether its last question was just
 *  decided or the host took its last cells off: its stats close, and the game ends, or the
 *  round shows its results (D-92), everyone saying when they are ready, until the host opens
 *  the next, which starts a final, or ends a game nobody qualifies to finish. */
export function closeRoundIfOver(room: RoomRecord): void {
  const game = room.game;
  if (!game || !roundFinished(game)) return;

  closeRoundStats(room, game.roundIndex);
  if (gameEnded(game)) room.endedAt = Date.now();
  else startRoundEnd(game);
}
