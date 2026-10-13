import type { WebSocket } from 'ws';
import { addSeat, moveSeat, removeSeat } from '../seats.ts';
import { commit, nameOf, present, send, senderOf } from './session.ts';

/** The host moves people between seats, at any moment before the game ends — a question
 *  under way stays exactly as it was, since it belongs to the seats, not the people. Each
 *  person moved is told their new seat directly: nothing else they receive says which one
 *  is theirs. */
export function handleMoveSeat(socket: WebSocket, seats: { from: number; to: number }): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.endedAt !== null) return;

  const { room } = sender;
  const moved = moveSeat(room, seats, nameOf(room, sender.presence));
  if (!moved) return;

  for (const [client, who] of present) {
    if (who.roomId !== room.roomId || !moved.includes(who.token)) continue;
    const seat = room.members.find((member) => member.token === who.token)?.seat;
    if (seat != null) send(client, { t: 'seat', seat });
  }
  commit(room);
}

/** The host adds a seat at the end of the table, at any moment before the game ends. */
export function handleAddSeat(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.endedAt !== null) return;
  if (addSeat(sender.room, nameOf(sender.room, sender.presence))) commit(sender.room);
}

/** The host takes a seat away. Whoever sat in it is sent out, as a kick does; everyone in
 *  the seats after it is told the seat they sit in now. */
export function handleRemoveSeat(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.endedAt !== null) return;

  const { room } = sender;
  const removed = removeSeat(room, seat, nameOf(room, sender.presence));
  if (!removed) return;

  for (const [client, who] of present) {
    if (who.roomId !== room.roomId) continue;
    if (who.token === removed.sentOut) {
      send(client, { t: 'kicked', roomId: room.roomId });
      present.delete(client);
      continue;
    }
    if (!removed.moved.includes(who.token)) continue;
    const now = room.members.find((member) => member.token === who.token)?.seat;
    if (now != null) send(client, { t: 'seat', seat: now });
  }
  commit(room);
}
