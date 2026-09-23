import type { JoinRoom, Role } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { freeRoles, holderOf, type RoomRecord, viewFor } from '../room.ts';
import { admit, forget, roomById } from '../store.ts';
import { broadcast, present, send, viewerOf } from './session.ts';

function mayTakeRole(room: RoomRecord, role: Role): boolean {
  return freeRoles(room).includes(role);
}

/** One socket is one person. A second join on the same socket replaces the first rather
 *  than quietly taking another seat. */
function leavePreviousRoom(socket: WebSocket): void {
  const already = present.get(socket);
  if (!already) return;

  const previous = roomById(already.roomId);
  present.delete(socket);
  if (previous) {
    forget(previous, already.token, null);
    broadcast(previous);
  }
}

export function handleJoin(socket: WebSocket, request: JoinRoom): void {
  leavePreviousRoom(socket);

  const room = roomById(request.roomId);
  if (!room) {
    send(socket, { t: 'join_refused', reason: 'no_such_room' });
    return;
  }
  if (room.endedAt !== null) {
    send(socket, { t: 'join_refused', reason: 'ended' });
    return;
  }

  const previously = request.token
    ? room.members.find((member) => member.token === request.token)
    : undefined;
  // Coming back to the same role is a return; asking for a different one is a new request.
  const returning = previously?.role === request.role;
  // The code is a player's way in, and knowing it is enough on its own (D-41).
  const knowsPin = request.pin === room.pin && request.role === 'player';

  // A host who was away comes back to an empty chair, but not to one somebody else is
  // sitting in by now: two hosts at once is not a thing that can be true.
  const host = holderOf(room, 'host');
  const hostTakenByAnother =
    request.role === 'host' && host !== undefined && host.token !== request.token;

  // Whether the role is free is asked first, so somebody told "wrong password" really did
  // get the password wrong.
  if ((!returning || hostTakenByAnother) && !mayTakeRole(room, request.role)) {
    send(socket, {
      t: 'join_refused',
      reason: request.role === 'player' ? 'room_full' : 'role_taken',
    });
    return;
  }

  // A password is asked of everyone who comes by link or list, every time — the person
  // who set it included. Nothing about having created the room gets past it, and the code
  // is the one exception, for a seat.
  //
  // Coming back is not coming in: a phone that locked, a browser that was swapped away
  // and reloaded, still holds its place here — the token proves it and the place is still
  // in the room. Leaving or being sent out takes the place away, and then the password is
  // asked again like anybody else's first visit.
  if (room.password !== '' && !returning && !knowsPin && request.password !== room.password) {
    send(socket, { t: 'join_refused', reason: 'wrong_password' });
    return;
  }

  const admission = admit(room, request.role, {
    name: request.name,
    pic: request.pic,
    // The old place is only reclaimed when the role is the same one.
    ...(returning && request.token !== undefined ? { token: request.token } : {}),
  });
  if (!admission) {
    send(socket, { t: 'join_refused', reason: 'room_full' });
    return;
  }

  const presence = {
    roomId: room.roomId,
    token: admission.member.token,
    role: admission.member.role,
  };
  present.set(socket, presence);

  send(socket, {
    t: 'joined',
    role: admission.member.role,
    seat: admission.member.seat,
    token: admission.member.token,
    room: viewFor(room, viewerOf(room, presence)),
  });
  broadcast(room);
}
