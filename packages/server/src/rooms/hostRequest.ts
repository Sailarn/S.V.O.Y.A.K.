import type { IncomingMessage } from 'node:http';
import { HOST_KEY_HEADER } from '@svoyak/protocol';
import type { RoomRecord } from './room.ts';

/** Whether this request comes from the browser that opened the room (D-41). */
export function fromHost(req: IncomingMessage, room: RoomRecord): boolean {
  return req.headers[HOST_KEY_HEADER] === room.hostKey;
}
