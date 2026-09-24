import { clockNow } from '../game/pause.ts';
import { startAnswerPlayback } from '../game/playback.ts';
import { nextStep, startSteps } from '../game/steps.ts';
import type { RoomRecord } from '../room.ts';
import { commit } from './session.ts';

/** The one pending step change per room, and the moment it was set for. Never persisted:
 *  after a restart a timed step waits for the host's «Далі». */
const stepTimers = new Map<string, { until: number; timer: NodeJS.Timeout }>();

/** Keeps the question's steps in step with the room (D-80): the first one starts the moment
 *  the content is on screen — and the answer's own clip the moment the answer is (D-88) — and a timed one moves on by itself when its time is up — held
 *  while the game is paused. Runs on every change, before it is saved and told. */
export function syncStepClock(room: RoomRecord): void {
  const game = room.game;
  if (game) {
    startSteps(game, clockNow(game));
    startAnswerPlayback(game, clockNow(game));
  }

  const until = game?.pausedSince == null ? (game?.open?.stepUntil ?? null) : null;
  const scheduled = stepTimers.get(room.roomId);
  if (scheduled?.until === until) return;

  clearTimeout(scheduled?.timer);
  stepTimers.delete(room.roomId);
  if (until === null) return;

  const timer = setTimeout(
    () => {
      stepTimers.delete(room.roomId);
      const current = room.game;
      if (!current || current.open?.stepUntil !== until || current.pausedSince !== null) return;
      if (nextStep(current)) commit(room);
    },
    Math.max(0, until - Date.now()),
  );
  timer.unref();
  stepTimers.set(room.roomId, { until, timer });
}
