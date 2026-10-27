import type { WebSocket } from 'ws';
import { roundDetail } from '../game/rounds.ts';
import { advanceShow, chooseFirst, type Standing } from '../game/show.ts';
import { clearReady } from '../lifecycle.ts';
import { note, type RoomRecord } from '../room.ts';
import { onRoomRemoved } from '../store.ts';
import { startFinalIfDue } from './final.ts';
import { commit, senderOf } from './session.ts';

/** The one pending card change per room. Never persisted: after a restart the show simply
 *  waits on its card until the host presses «Далі». */
const showTimers = new Map<string, NodeJS.Timeout>();
onRoomRemoved((roomId) => {
  clearTimeout(showTimers.get(roomId));
  showTimers.delete(roomId);
});

/** Every seated player and their score, for who picks first. */
function standingsOf(room: RoomRecord): Standing[] {
  return room.members
    .flatMap((member) => (member.seat === null ? [] : [member.seat]))
    .map((seat) => ({ seat, score: room.scores[seat] ?? 0 }));
}

/** Moves the show on one card, and on to the round itself once it is over. A final round
 *  starts its striking here; a final nobody qualifies for is the end of the game. */
export function moveShowOn(room: RoomRecord): boolean {
  const game = room.game;
  if (!game || game.pausedSince !== null) return false;

  const fromResults = game.show?.step === 'roundEnd';
  const outcome = advanceShow(game, standingsOf(room));
  if (outcome === 'none') return false;
  if (fromResults) {
    clearReady(room);
    note(room, { kind: 'event', who: '', event: 'roundStarted', detail: roundDetail(game) });
  }
  commit(room);
  scheduleShow(room);
  if (outcome === 'final') {
    void startFinalIfDue(room).then((started) => {
      if (started !== 'nobody') return;
      room.endedAt = Date.now();
      commit(room);
    });
  }
  return true;
}

/** Sets the show's card to change by itself when its time is up (D-74) — skipped when the
 *  card was already moved on by the host, or while the game is paused (resuming schedules
 *  it again, pushed back by the pause). */
export function scheduleShow(room: RoomRecord): void {
  clearTimeout(showTimers.get(room.roomId));
  showTimers.delete(room.roomId);

  const show = room.game?.show;
  if (!show || show.until === null || room.game?.pausedSince != null) return;

  const { startedAt } = show;
  const timer = setTimeout(
    () => {
      showTimers.delete(room.roomId);
      if (room.game?.show?.startedAt !== startedAt) return;
      moveShowOn(room);
    },
    Math.max(0, show.until - Date.now()),
  );
  timer.unref();
  showTimers.set(room.roomId, timer);
}

/** The host moves the show on sooner — «Далі». */
export function handleAdvanceShow(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (sender) moveShowOn(sender.room);
}

/** The host settles who picks first among the lowest scores tied. */
export function handleChooseFirst(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || !chooseFirst(game, seat)) return;
  commit(sender.room);
}
