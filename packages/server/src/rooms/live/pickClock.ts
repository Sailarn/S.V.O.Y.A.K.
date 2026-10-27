import { clockNow } from '../game/pause.ts';
import { pickQuestion } from '../game/pick.ts';
import { awaitsPick, randomUnplayedCell, syncPickDeadline } from '../game/pickClock.ts';
import { note, type RoomRecord, seatName, takenSeats } from '../room.ts';
import { onRoomRemoved } from '../store.ts';
import { commit, packOf } from './session.ts';

/** The one pending automatic pick per room, and the deadline it was set for. Never
 *  persisted: after a restart the picker's clock starts again with the next change. */
const pickTimers = new Map<string, { deadline: number; timer: NodeJS.Timeout }>();
onRoomRemoved((roomId) => {
  clearTimeout(pickTimers.get(roomId)?.timer);
  pickTimers.delete(roomId);
});

/** The picker ran out of time: the server picks for them, at random (D-75), and the feed
 *  says so. Skipped when the turn already moved on or the game is paused. */
async function pickForThePicker(room: RoomRecord, deadline: number): Promise<void> {
  pickTimers.delete(room.roomId);
  const game = room.game;
  if (!game || game.pickDeadline !== deadline || game.pausedSince !== null) return;

  const pack = await packOf(room);
  const cell = randomUnplayedCell(game);
  if (!pack || !cell || game.pickDeadline !== deadline) return;
  if (!pickQuestion(game, pack, cell, [...takenSeats(room)])) return;

  const theme = game.rounds[game.roundIndex]?.themes[cell.themeIndex];
  note(room, {
    kind: 'event',
    who: game.pickerSeat === null ? '' : (seatName(room, game.pickerSeat) ?? ''),
    event: 'autoPicked',
    detail: {
      kind: 'cell',
      theme: theme?.name ?? '',
      price: theme?.questions[cell.questionIndex]?.price ?? 0,
    },
  });
  commit(room);
}

/** Keeps the picker's clock in step with the room — started when the board begins waiting
 *  on the picker, cleared when it stops, held while the game is paused — and the automatic
 *  pick scheduled for it. Runs on every change, before it is saved and told. */
export function syncPickClock(room: RoomRecord): void {
  const game = room.game;
  if (game) syncPickDeadline(game, room.endedAt === null && awaitsPick(game), clockNow(game));

  const deadline = game?.pausedSince == null ? (game?.pickDeadline ?? null) : null;
  const scheduled = pickTimers.get(room.roomId);
  if (scheduled?.deadline === deadline) return;

  clearTimeout(scheduled?.timer);
  pickTimers.delete(room.roomId);
  if (deadline === null) return;

  const timer = setTimeout(
    () => void pickForThePicker(room, deadline),
    Math.max(0, deadline - Date.now()),
  );
  timer.unref();
  pickTimers.set(room.roomId, { deadline, timer });
}
