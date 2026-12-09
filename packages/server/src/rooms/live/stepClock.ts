import { questionClocks } from '@svoyak/protocol';
import { floorClockDue, startFloorClock } from '../game/handover.ts';
import { clockNow } from '../game/pause.ts';
import { startAnswerPlayback } from '../game/playback.ts';
import { syncReading } from '../game/reading.ts';
import { nextStep, startSteps, waitsForItsClip } from '../game/steps.ts';
import type { RoomRecord } from '../room.ts';
import { forgetWithRoom } from '../store.ts';
import { commit } from './session.ts';

/** The one pending step change per room, and the moment it was set for. Never persisted:
 *  after a restart a timed step waits for the host's «Далі». */
const stepTimers = new Map<string, { until: number; timer: NodeJS.Timeout }>();
forgetWithRoom(stepTimers, ({ timer }) => clearTimeout(timer));

/** Keeps the question's steps in step with the room (D-80): the first one starts the moment
 *  the content is on screen — and the answer's own clip the moment the answer is (D-88) —
 *  and a timed one moves on by itself when its time is up, held while the game is paused;
 *  a given floor's answer clock starts once it has all played (D-95). Runs on every change,
 *  before it is saved and told. */
export function syncStepClock(room: RoomRecord): void {
  const game = room.game;
  if (game) {
    startSteps(game, clockNow(game));
    startAnswerPlayback(game, clockNow(game));
    if (game.open) syncReading(game.open, room.rules);
    // A given floor's clock, once the question has played through (D-95) — a last clip it
    // waits for ends on the host's device, which says so, or the host goes on.
    const open = game.open;
    if (open && floorClockDue(open) && !waitsForItsClip(open)) {
      startFloorClock(game, questionClocks(open, room.rules).answerSeconds, clockNow(game));
    }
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
