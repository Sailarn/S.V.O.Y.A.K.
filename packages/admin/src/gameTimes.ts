import type { GameRow } from '@svoyak/protocol';

/** How long a game ran, all of it and in play: from its start to its end (or its last
 *  minute on the server), less every pause. Null when it never started. */
export function gameTimes(game: GameRow): { totalMs: number; playedMs: number } | null {
  if (game.startedAt === null) return null;
  const totalMs = (game.endedAt ?? game.lastSeenAt) - game.startedAt;
  const playedMs = Math.max(0, totalMs - game.pausedHostMs - game.pausedAutoMs);
  return { totalMs, playedMs };
}
