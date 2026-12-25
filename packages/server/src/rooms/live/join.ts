import type { JoinRefusedReason, JoinRoom, Role } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { takesNoNewcomers } from '../../control/service.ts';
import { logRefusedJoin } from '../../logs/joinLog.ts';
import { admit, forget } from '../members.ts';
import { freeRoles, holderOf, type Member, type RoomRecord, viewFor } from '../room.ts';
import { roomById } from '../store.ts';
import { broadcast, commit, type Presence, present, send, viewerOf } from './session.ts';
import { viewSentWithJoin } from './viewSync.ts';

function mayTakeRole(room: RoomRecord, role: Role): boolean {
  return freeRoles(room).includes(role);
}

/** One socket is one person. A second join on the same socket replaces the first rather
 *  than quietly taking another seat. */
function leavePreviousRoom(socket: WebSocket, request: JoinRoom): void {
  const already = present.get(socket);
  if (!already) return;
  // The same person asking again for the place this connection already holds is not a move
  // to another room: giving the place up first would make them a stranger to it.
  const sameAgain =
    already.roomId === request.roomId &&
    already.role === request.role &&
    already.token === request.token;
  if (sameAgain) return;

  const previous = roomById(already.roomId);
  present.delete(socket);
  if (previous) {
    forget(previous, already.token, null);
    broadcast(previous);
  }
}

/** Turns a join away (D-107): the reason — and, for a full room with an away seat, when that
 *  seat is freed — and a line in the log of refused joins, to read afterwards. */
function refuse(
  socket: WebSocket,
  request: JoinRoom,
  reason: JoinRefusedReason,
  room: RoomRecord | undefined,
): void {
  send(socket, { t: 'join_refused', reason });
  logRefusedJoin({
    roomId: request.roomId,
    role: request.role,
    name: request.name,
    reason,
    tokenGiven: request.token !== undefined,
    tokenKnown: room?.members.some((member) => member.token === request.token) ?? false,
  });
}

/** Lets a screen in: the whole room as it may see it, which its patches build on from now
 *  on (D-206). */
function sendJoined(
  socket: WebSocket,
  room: RoomRecord,
  admitted: { member: Member; presence: Presence },
): void {
  const { member, presence } = admitted;
  const view = viewFor(room, viewerOf(room, presence));
  send(socket, {
    t: 'joined',
    role: member.role,
    seat: member.seat,
    token: member.token,
    room: view,
  });
  viewSentWithJoin(socket, view);
}

/** A join this connection already got through, sent again: a phone that queued its join
 *  while offline flushes the whole queue when it is back, every copy with the token it had
 *  before its seat was released. The place it was given then is the answer to each copy —
 *  nobody is let go and taken in again, and the feed hears of the arrival once. */
function repeatedJoin(socket: WebSocket, request: JoinRoom): boolean {
  const already = present.get(socket);
  if (!already || already.roomId !== request.roomId || already.role !== request.role) {
    return false;
  }
  const room = roomById(request.roomId);
  const member = room?.members.find((entry) => entry.token === already.token);
  if (!room || !member) return false;
  const tokenStale =
    request.token === undefined || !room.members.some((entry) => entry.token === request.token);
  if (!tokenStale) return false;

  sendJoined(socket, room, { member, presence: already });
  return true;
}

export function handleJoin(socket: WebSocket, request: JoinRoom): void {
  if (repeatedJoin(socket, request)) return;
  leavePreviousRoom(socket, request);

  const room = roomById(request.roomId);
  if (!room) {
    refuse(socket, request, 'no_such_room', undefined);
    return;
  }
  const previously = request.token
    ? room.members.find((member) => member.token === request.token)
    : undefined;
  // Coming back to the same role is a return; asking for a different one is a new request.
  const returning = previously?.role === request.role;
  // A stopped server (D-169) lets people back to their own place, and nobody new in.
  if (!returning && takesNoNewcomers()) {
    refuse(socket, request, 'closed', room);
    return;
  }
  // The code is a player's way in, and knowing it is enough on its own (D-41).
  const knowsPin = request.pin === room.pin && request.role === 'player';
  // A finished game is its final standings, for anyone with the way in: a place held in it
  // comes back as it was — the host and the TV reloading after the end included — and
  // anybody else watches, since there is no seat left to give.
  const role = room.endedAt !== null && !returning ? 'watcher' : request.role;

  // A host who was away comes back to an empty chair, but not to one somebody else is
  // sitting in by now: two hosts at once is not a thing that can be true.
  const host = holderOf(room, 'host');
  const hostTakenByAnother = role === 'host' && host !== undefined && host.token !== request.token;

  // Whether the role is free is asked first, so somebody told "wrong password" really did
  // get the password wrong.
  if ((!returning || hostTakenByAnother) && !mayTakeRole(room, role)) {
    refuse(socket, request, role === 'player' ? 'room_full' : 'role_taken', room);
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
    refuse(socket, request, 'wrong_password', room);
    return;
  }

  const admission = admit(room, role, {
    name: request.name,
    pic: request.pic,
    // The old place is only reclaimed when the role is the same one.
    ...(request.token === undefined
      ? {}
      : { [returning ? 'token' : 'formerToken']: request.token }),
  });
  if (!admission) {
    refuse(socket, request, 'room_full', room);
    return;
  }

  const presence = {
    roomId: room.roomId,
    token: admission.member.token,
    role: admission.member.role,
  };
  present.set(socket, presence);

  sendJoined(socket, room, { member: admission.member, presence });
  // Through the room's commit, not a bare broadcast: a player coming back during a question
  // meets the away rule (D-222) at once.
  commit(room);
}
