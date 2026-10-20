import type { SetAccess } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { note } from '../room.ts';
import { commit, nameOf, senderOf } from './session.ts';

/** The host changes the way into the room while it runs (D-152): its password, whether it
 *  is in the game list, its voice chat link. The feed says what changed — never the
 *  password itself. */
export function handleSetAccess(socket: WebSocket, change: SetAccess): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  const { room } = sender;
  const who = nameOf(room, sender.presence);
  if (change.password !== undefined && change.password !== room.password) {
    room.password = change.password;
    const detail = { kind: 'switch' as const, on: room.password !== '' };
    note(room, { kind: 'event', who, event: 'passwordChanged', detail });
  }
  if (change.listed !== undefined && change.listed !== room.listed) {
    room.listed = change.listed;
    note(room, {
      kind: 'event',
      who,
      event: 'listedChanged',
      detail: { kind: 'switch', on: change.listed },
    });
  }
  if (change.voiceLink !== undefined && change.voiceLink !== room.voiceLink) {
    room.voiceLink = change.voiceLink;
    const detail = { kind: 'switch' as const, on: room.voiceLink !== null };
    note(room, { kind: 'event', who, event: 'voiceLinkChanged', detail });
  }
  commit(room);
}
