import type { ChangeVerdict } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { changeVerdict, correctScore } from '../scores.ts';
import { commit, nameOf, senderOf } from './session.ts';

/** The host types a seat's score over, at any moment of a game that has started and not
 *  yet ended — the feed carries the change for the whole table to see. */
export function handleSetScore(socket: WebSocket, change: { seat: number; score: number }): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null || sender.room.endedAt !== null) return;

  if (!correctScore(sender.room, change, nameOf(sender.room, sender.presence))) return;
  commit(sender.room);
}

/** The host changes a verdict already given (D-87), from its line in the feed — while the
 *  game is on, the same as typing a score over. */
export function handleChangeVerdict(socket: WebSocket, change: ChangeVerdict): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null || sender.room.endedAt !== null) return;

  const { entryId, outcome, multiplier } = change;
  const hostName = nameOf(sender.room, sender.presence);
  if (!changeVerdict(sender.room, { entryId, outcome, multiplier }, hostName)) return;
  commit(sender.room);
}
