import { readingOpensAt } from '../game/reading.ts';
import type { RoomRecord } from '../room.ts';
import { forgetWithRoom } from '../store.ts';
import { armFor } from './buzzer.ts';

/** The one pending opening of the buzzers per room, once the question's text is all read
 *  out (SIGame's `PartialText`). Never persisted: after a restart the host's «Далі» does it. */
const readingTimers = new Map<string, { until: number; timer: NodeJS.Timeout }>();
forgetWithRoom(readingTimers, ({ timer }) => clearTimeout(timer));

/** Opens the buzzers — or everyone's writing, or a given floor's clock — the moment the text
 *  on screen has been read out, held while the game is paused. Runs on every change, after
 *  the step clock has brought the reading in line. */
export function syncReadingClock(room: RoomRecord): void {
  const game = room.game;
  const open = game?.pausedSince == null ? game?.open : null;
  const until = open ? readingOpensAt(open) : null;
  const scheduled = readingTimers.get(room.roomId);
  if (scheduled?.until === until) return;

  clearTimeout(scheduled?.timer);
  readingTimers.delete(room.roomId);
  if (until === null) return;

  const timer = setTimeout(
    () => {
      readingTimers.delete(room.roomId);
      const current = room.game;
      if (!current?.open || current.pausedSince !== null) return;
      if (readingOpensAt(current.open) !== until) return;
      armFor(room);
    },
    Math.max(0, until - Date.now()),
  );
  timer.unref();
  readingTimers.set(room.roomId, { until, timer });
}
