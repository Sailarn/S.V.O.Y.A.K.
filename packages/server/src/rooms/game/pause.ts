import type { GameRecord } from './record.ts';
import { holdShow } from './show.ts';

/** The host stops the game for the players (a pause freezes the players only — the host's
 *  own controls never wait). Refuses when it is already paused. Paused this way, it is the
 *  host's own pause (`pausedFor` null) until the caller says whose dropping off it was. */
export function pauseGame(game: GameRecord, now = Date.now()): boolean {
  if (game.pausedSince != null) return false;
  game.pausedSince = now;
  game.pausedFor = null;
  return true;
}

/** The game runs again, every clock exactly where the pause stopped it: whichever clock
 *  was actually running — the table's think clock (unless the race had already paused it,
 *  `pausedAt`) and the answerer's own — moves on by the length of the pause, and so does
 *  the moment media syncs against, so a clip picks up where it stopped rather than jumping
 *  ahead. Refuses when the game is not paused. */
export function resumeGame(game: GameRecord, now = Date.now()): boolean {
  if (game.pausedSince == null) return false;

  const pauseMs = now - game.pausedSince;
  game.pausedSince = null;
  game.pausedFor = null;
  holdShow(game.show, pauseMs);
  if (game.pickDeadline != null) game.pickDeadline += pauseMs;

  const open = game.open;
  if (!open) return true;
  if (open.thinkDeadline !== null && open.pausedAt === null) open.thinkDeadline += pauseMs;
  if (open.answerDeadline !== null) open.answerDeadline += pauseMs;
  open.shownAt += pauseMs;
  if (open.stepStartedAt !== null) open.stepStartedAt += pauseMs;
  if (open.stepUntil !== null) open.stepUntil += pauseMs;
  return true;
}
