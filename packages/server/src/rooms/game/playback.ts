import { type Playback, type PlaybackAction, playbackPosition } from '@svoyak/protocol';
import type { GameRecord } from './record.ts';

/** A clip starting from its beginning now, as everyone will hear it (D-88). */
export function freshPlayback(now: number): Playback {
  return { playing: true, at: 0, anchoredAt: now, heldSince: null };
}

/** The host plays, pauses or seeks a shared clip (D-88): play runs it from `position`, pause
 *  stops it there, seek moves it there and keeps it playing or not. A hold for an answer is
 *  left as it is — the clip resumes from the new point when it is let go. */
export function controlPlayback(
  playback: Playback,
  control: { action: PlaybackAction; position: number },
  now: number,
): void {
  const { action, position } = control;
  playback.at = position;
  playback.anchoredAt = playback.heldSince ?? now;
  if (action === 'play') playback.playing = true;
  if (action === 'pause') playback.playing = false;
}

/** A buzzer's winner is answering: the clip stops where it is, for everyone (D-67, D-88). */
export function holdPlayback(playback: Playback, now: number): void {
  playback.heldSince ??= now;
}

/** The answer is over and the question goes on: the clip runs again from where the hold
 *  stopped it. */
export function releasePlayback(playback: Playback, now: number): void {
  if (playback.heldSince === null) return;
  playback.at = playbackPosition(playback, null, playback.heldSince);
  playback.anchoredAt = now;
  playback.heldSince = null;
}

/** A pause moves every clip on by its length, as it does every clock (D-61). */
export function shiftPlayback(playback: Playback | null, pauseMs: number): void {
  if (!playback) return;
  playback.anchoredAt += pauseMs;
  if (playback.heldSince !== null) playback.heldSince += pauseMs;
}

/** The answer's own clip starts, for everyone, the moment the answer is shown (D-83). Says
 *  whether it did. */
export function startAnswerPlayback(game: GameRecord, now: number): boolean {
  const open = game.open;
  if (!open?.reveal || open.answerPlayback !== null) return false;
  open.answerPlayback = freshPlayback(now);
  return true;
}
