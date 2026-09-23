import type { LiveRules } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { commit, senderOf } from './session.ts';

/** The host changes a rule that may change while the game runs (`LiveRules`, D-57) —
 *  nothing else in the room's rules can be reached from here. */
export function handleSetLiveRules(socket: WebSocket, rules: Partial<LiveRules>): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  sender.room.rules = { ...sender.room.rules, ...rules };
  commit(sender.room);
}
