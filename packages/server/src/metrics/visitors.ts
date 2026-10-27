import type { IncomingMessage } from 'node:http';
import type { Devices, LiveConnection, Place, Places } from '@svoyak/protocol';
import type { WebSocket, WebSocketServer } from 'ws';
import { placeOf } from '../geo/lookup.ts';
import { clientAddress } from '../limits/address.ts';
import { present } from '../rooms/live/session.ts';
import { roomById } from '../rooms/store.ts';
import { type Device, deviceParts } from './device.ts';
import { devicesTally, noteDevice } from './deviceHistory.ts';
import { notePlace, placesTally } from './placeHistory.ts';

/** Every open connection (D-165, D-170): the device it is on, its address and where that
 *  is. The address lives only as long as the connection; the history keeps the device and
 *  the place. */
interface Visitor {
  device: Device;
  address: string;
  place: Place | null;
  since: number;
}

const open = new Map<WebSocket, Visitor>();

/** Counts every connection by device and place, while it is open and in the history. */
export function watchVisitors(sockets: WebSocketServer): void {
  sockets.on('connection', (socket: WebSocket, request: IncomingMessage) => {
    const now = Date.now();
    const address = clientAddress(request);
    const visitor: Visitor = {
      device: deviceParts(request.headers['user-agent'] ?? ''),
      address,
      place: placeOf(address, now),
      since: now,
    };
    open.set(socket, visitor);
    noteDevice(visitor.device, now);
    if (visitor.place) notePlace(visitor.place, now);
    socket.once('close', () => open.delete(socket));
  });
}

export function devicesNow(): Devices {
  return devicesTally([...open.values()].map(({ device }) => ({ ...device, count: 1 })));
}

export function placesNow(): Places {
  return placesTally(
    [...open.values()].flatMap(({ place }) => (place ? [{ ...place, count: 1 }] : [])),
  );
}

/** Every place a room's connected screens are in now. */
export function placesIn(roomId: string): Place[] {
  const places: Place[] = [];
  for (const [socket, visitor] of open) {
    if (present.get(socket)?.roomId === roomId && visitor.place) places.push(visitor.place);
  }
  return places;
}

/** Every open connection, newest first, with the game and the role it holds. */
export function liveConnections(): LiveConnection[] {
  return [...open]
    .map(([socket, visitor]) => {
      const presence = present.get(socket);
      const member = presence
        ? roomById(presence.roomId)?.members.find((each) => each.token === presence.token)
        : undefined;
      return {
        address: visitor.address,
        place: visitor.place,
        system: visitor.device.system,
        browser: visitor.device.browser,
        since: visitor.since,
        roomId: presence?.roomId ?? null,
        role: presence?.role ?? null,
        name: member?.name ?? null,
      };
    })
    .sort((left, right) => right.since - left.since);
}
