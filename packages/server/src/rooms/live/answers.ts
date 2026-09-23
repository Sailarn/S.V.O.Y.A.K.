import type { WebSocket } from 'ws';
import { submitAnswer } from '../game/writing.ts';
import { commit, seatOf, senderOf } from './session.ts';

/** A player's own typed answer (D-72) — always for their own seat, never anyone else's. */
export function handleSubmitAnswer(socket: WebSocket, text: string): void {
  const sender = senderOf(socket, 'player');
  const game = sender?.room.game;
  if (!sender || !game) return;

  const seat = seatOf(sender.room, sender.presence);
  if (seat === null || !submitAnswer(game, { seat, text, now: Date.now() })) return;
  commit(sender.room);
}
