import type { WebSocket } from 'ws';
import { correctScore } from '../scores.ts';
import { commit, nameOf, senderOf } from './session.ts';

/** The host types a seat's score over, at any moment of a game that has started and not
 *  yet ended — the feed carries the change for the whole table to see. */
export function handleSetScore(socket: WebSocket, change: { seat: number; score: number }): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null || sender.room.endedAt !== null) return;

  if (!correctScore(sender.room, change, nameOf(sender.room, sender.presence))) return;
  commit(sender.room);
}
