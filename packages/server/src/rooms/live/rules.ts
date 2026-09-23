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
  const before = room.rules;
  room.rules = { ...room.rules, ...rules };
  const who = nameOf(room, sender.presence);
  const { watchersOnlySound, falseStart, falseStartSeconds: seconds, autoPause } = room.rules;
  if (watchersOnlySound !== before.watchersOnlySound) {
    const detail = { kind: 'switch' as const, on: watchersOnlySound };
    note(room, { kind: 'event', who, event: 'mediaSoundChanged', detail });
  }
  if (falseStart !== before.falseStart || seconds !== before.falseStartSeconds) {
    const detail = { kind: 'falseStart' as const, on: falseStart, seconds };
    note(room, { kind: 'event', who, event: 'falseStartChanged', detail });
  }
  if (autoPause !== before.autoPause) {
    const detail = { kind: 'switch' as const, on: autoPause };
    note(room, { kind: 'event', who, event: 'autoPauseChanged', detail });
  }
  commit(room);
}
