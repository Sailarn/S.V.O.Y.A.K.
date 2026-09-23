import type { WebSocket } from 'ws';
import { moveSeat } from '../seats.ts';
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
