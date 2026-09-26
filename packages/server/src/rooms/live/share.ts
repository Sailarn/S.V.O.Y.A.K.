import type { WebSocket } from 'ws';
import { commit, senderOf } from './session.ts';

/** The host puts the game's QR code, PIN and link on every screen at the table, or takes
 *  it down (D-99) — in the lobby or mid-game alike. */
export function handleShowShare(socket: WebSocket, shown: boolean): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  sender.room.shareShown = shown;
  commit(sender.room);
}
