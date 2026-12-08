import {
  applyPatch,
  type RoomView as FullRoomView,
  parseServerMessage,
  type Role,
  SOCKET_PATH,
} from '@svoyak/protocol';
import { WebSocket } from 'ws';
import { base, PING_EVERY_MS } from './settings.ts';

/** A room as a broadcast carries it: the feed travels on its own. */
export type RoomView = Omit<FullRoomView, 'feed'>;

export interface Screen {
  socket: WebSocket;
  seat: number | null;
  room: RoomView | null;
  roundTrips: number[];
  send: (message: Record<string, unknown>) => void;
  onRoom: (listener: (room: RoomView) => void) => void;
}

export async function screen(roomId: string, role: Role, name: string): Promise<Screen> {
  const socket = new WebSocket(`${base.replace(/^http/, 'ws')}${SOCKET_PATH}`);
  const listeners: Array<(room: RoomView) => void> = [];
  const self: Screen = {
    socket,
    seat: null,
    room: null,
    roundTrips: [],
    send: (message) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    onRoom: (listener) => listeners.push(listener),
  };
  socket.on('message', (raw) => {
    const message = parseServerMessage(String(raw));
    if (!message) return;
    if (message.t === 'pong') self.roundTrips.push(Date.now() - message.echo);
    if (message.t === 'joined') self.seat = message.seat ?? null;
    const room =
      message.t === 'joined' || message.t === 'room'
        ? message.room
        : message.t === 'room_patch' && self.room
          ? applyPatch(self.room, message.ops)
          : null;
    if (room) {
      self.room = room;
      for (const listener of listeners) listener(room);
    }
  });
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  self.send({ t: 'join', roomId, role, name, pic: null });
  const pinging = setInterval(() => self.send({ t: 'ping', at: Date.now() }), PING_EVERY_MS);
  socket.on('close', () => clearInterval(pinging));
  return self;
}
