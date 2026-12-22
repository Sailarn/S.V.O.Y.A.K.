import type { WebSocket } from 'ws';
import { setCellPlayed } from '../game/board.ts';
import type { Cell } from '../game/record.ts';
import { closeRoundIfOver } from './roundOver.ts';
import { commit, senderOf } from './session.ts';

/** The host takes a cell off the current round's board, or puts a played one back. Never
 *  once the game has ended. Taking off the last cells ends the round as playing them would. */
export function handleSetCell(socket: WebSocket, cell: Cell, played: boolean): void {
  const sender = senderOf(socket, 'host');
  const game = sender?.room.game;
  if (!sender || !game || sender.room.endedAt !== null) return;

  if (!setCellPlayed(game, cell, played)) return;
  closeRoundIfOver(sender.room);
  commit(sender.room);
}
