/** Who stopped a game: its host, or the game itself — someone dropping off, or the server
 *  being paused or restarted. */
export const PauseCause = { host: 'host', auto: 'auto' } as const;
export type PauseCause = (typeof PauseCause)[keyof typeof PauseCause];

/** Milliseconds a game has spent paused, by who paused it. */
export type PausedTotals = Record<PauseCause, number>;

interface PausedGame {
  pausedSince: number | null;
  pauseCause?: PauseCause;
  pausedTotals?: PausedTotals;
}

const NONE: PausedTotals = { host: 0, auto: 0 };

/** Adds the pause ending now to the game's totals. */
export function addEndedPause(game: PausedGame, now: number): void {
  game.pausedTotals = pausedTotalsAt(game, now);
  delete game.pauseCause;
}

/** How long the game has been paused by each cause, the pause still running counted up to
 *  `now`. */
export function pausedTotalsAt(game: PausedGame, now: number): PausedTotals {
  const totals = { ...(game.pausedTotals ?? NONE) };
  if (game.pausedSince !== null) {
    totals[game.pauseCause ?? PauseCause.host] += Math.max(0, now - game.pausedSince);
  }
  return totals;
}
