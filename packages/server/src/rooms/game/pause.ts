import { addEndedPause, PauseCause } from './pauseTotals.ts';
import { shiftPlayback } from './playback.ts';
import type { GameRecord } from './record.ts';
import { holdShow } from './show.ts';

/** The moment a clock starting now counts from: now, or — while the game is paused — the
 *  moment the pause began. Resuming pushes every clock on by the whole pause, so a clock the
 *  host starts mid-pause (buzzers, writing, a question coming up) then starts at its full
 *  length the moment play resumes, rather than carrying the part of the pause before it
 *  was started as extra time. */
export function clockNow(game: GameRecord, now = Date.now()): number {
  return game.pausedSince ?? now;
}

/** The host stops the game for the players (a pause freezes the players only — the host's
 *  own controls never wait). Refuses when it is already paused. `cause` says who stopped it,
 *  for the game's pause totals; the caller says whose dropping off it was, if anyone's. */
export function pauseGame(
  game: GameRecord,
  now = Date.now(),
  cause: PauseCause = PauseCause.host,
): boolean {
  if (game.pausedSince != null) return false;
  game.pausedSince = now;
  game.pausedFor = null;
  game.pauseCause = cause;
  return true;
}

/** Locks still running when the pause began, moved on by it; one already run out stays so. */
function shiftLocks(
  until: Record<number, number>,
  pause: { since: number; ms: number },
): Record<number, number> {
  return Object.fromEntries(
    Object.entries(until).map(([seat, at]) => [seat, at > pause.since ? at + pause.ms : at]),
  );
}

/** The game runs again, every clock exactly where the pause stopped it: whichever clock
 *  was actually running — the table's think clock (unless the race had already paused it,
 *  `pausedAt`) and the answerer's own — moves on by the length of the pause, and so do a
 *  held buzzer's lock (a false start's, a return's) and the moment media syncs against, so a clip picks up where it stopped rather than jumping
 *  ahead. Refuses when the game is not paused. */
export function resumeGame(game: GameRecord, now = Date.now()): boolean {
  if (game.pausedSince == null) return false;

  const pause = { since: game.pausedSince, ms: now - game.pausedSince };
  const pauseMs = pause.ms;
  addEndedPause(game, now);
  game.pausedSince = null;
  game.pausedFor = null;
  holdShow(game.show, pauseMs);
  if (game.pickDeadline != null) game.pickDeadline += pauseMs;

  const open = game.open;
  if (!open) return true;
  if (open.thinkDeadline !== null && open.pausedAt === null) open.thinkDeadline += pauseMs;
  if (open.answerDeadline !== null) open.answerDeadline += pauseMs;
  open.falseStartUntil = shiftLocks(open.falseStartUntil, pause);
  if (open.backUntil) open.backUntil = shiftLocks(open.backUntil, pause);
  open.shownAt += pauseMs;
  if (open.stepStartedAt !== null) open.stepStartedAt += pauseMs;
  if (open.stepUntil !== null) open.stepUntil += pauseMs;
  shiftPlayback(open.playback, pauseMs);
  shiftPlayback(open.background?.playback ?? null, pauseMs);
  shiftPlayback(open.answerPlayback, pauseMs);
  return true;
}
