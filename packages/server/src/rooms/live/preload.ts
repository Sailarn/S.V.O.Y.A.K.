import type { PreloadProgress, ServerMessage } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { note } from '../room.ts';
import { onRoomRemoved } from '../store.ts';
import { commit, nameOf, present, seatOf, senderOf } from './session.ts';

/** Who has already said they finished which round, per room — so a page reloaded mid-round
 *  does not say it twice. */
const finished = new Map<string, Set<string>>();
onRoomRemoved((roomId) => finished.delete(roomId));

/** Whether this is the first time this person says they loaded this round; remembers it. */
function firstFinish(roomId: string, who: string): boolean {
  const said = finished.get(roomId) ?? new Set<string>();
  finished.set(roomId, said);
  if (said.has(who)) return false;
  said.add(who);
  return true;
}

/** A screen's progress on the current round's media (D-134): a seat's goes to everyone's
 *  card for it, as a message of its own; the end goes in the feed, once per person and
 *  round, with how many files failed. Progress on any other round is old news. */
export function handlePreloadProgress(socket: WebSocket, report: PreloadProgress): void {
  const sender = senderOf(socket);
  const game = sender?.room.game;
  if (!sender || !game || report.roundIndex !== game.roundIndex) return;

  const { room, presence } = sender;
  const seat = seatOf(room, presence);
  if (seat !== null) {
    const { roundIndex, percent } = report;
    const message: ServerMessage = { t: 'seat_preload', seat, roundIndex, percent };
    const payload = JSON.stringify(message);
    for (const [client, who] of present) if (who.roomId === room.roomId) client.send(payload);
  }

  if (report.percent < 100 || !firstFinish(room.roomId, `${report.roundIndex}:${presence.token}`)) {
    return;
  }
  note(room, {
    kind: 'event',
    who: nameOf(room, presence),
    event: 'preloaded',
    detail: { kind: 'preload', round: report.roundIndex + 1, failed: report.failed },
  });
  commit(room);
}
