import type { AwardQuestion, ChangeScore, SetScore } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { changeScoreLine } from '../scoreLines.ts';
import { correctScore } from '../scores.ts';
import { awardQuestion } from '../unscored.ts';
import { commit, nameOf, senderOf } from './session.ts';

/** The host types a seat's score over, at any moment of a game that has started and not
 *  yet ended — the feed carries the change for the whole table to see. */
export function handleSetScore(socket: WebSocket, change: SetScore): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null || sender.room.endedAt !== null) return;

  if (!correctScore(sender.room, change, nameOf(sender.room, sender.presence))) return;
  commit(sender.room);
}

/** The host changes a score line, from the feed (D-231) — while the game is on, the same as
 *  typing a score over. */
export function handleChangeScore(socket: WebSocket, change: ChangeScore): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null || sender.room.endedAt !== null) return;

  if (!changeScoreLine(sender.room, change, nameOf(sender.room, sender.presence))) return;
  commit(sender.room);
}

/** The host gives points for a question that is over, from its heading in the feed — while the
 *  game is on, like changing a line. */
export function handleAwardQuestion(socket: WebSocket, award: AwardQuestion): void {
  const sender = senderOf(socket, 'host');
  if (!sender || sender.room.startedAt === null || sender.room.endedAt !== null) return;

  if (!awardQuestion(sender.room, award)) return;
  commit(sender.room);
}
