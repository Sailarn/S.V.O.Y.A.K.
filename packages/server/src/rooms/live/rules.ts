import type { LiveRules } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { note } from '../room.ts';
import { commit, nameOf, senderOf } from './session.ts';

/** The host changes a rule that may change while the game runs (`LiveRules`, D-57) —
 *  nothing else in the room's rules can be reached from here. */
export function handleSetLiveRules(socket: WebSocket, rules: Partial<LiveRules>): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  const { room } = sender;
  const soundBefore = room.rules.watchersOnlySound;
  room.rules = { ...room.rules, ...rules };
  if (room.rules.watchersOnlySound !== soundBefore) {
    const who = nameOf(room, sender.presence);
    const detail = { kind: 'switch' as const, on: room.rules.watchersOnlySound };
    note(room, { kind: 'event', who, event: 'mediaSoundChanged', detail });
  }
  commit(room);
}
