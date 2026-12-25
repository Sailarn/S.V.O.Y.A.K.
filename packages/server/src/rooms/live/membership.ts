import { RoomGone } from '@svoyak/protocol';
import type { WebSocket } from 'ws';
import { clearLeftSeat, forget, markAway, say, setReady } from '../members.ts';
import { removeRoom, roomById } from '../store.ts';
import { noteAbsence } from './absence.ts';
import { pauseForMissing, pauseIfStillAway } from './pause.ts';
import { broadcast, commit, present, senderOf } from './session.ts';

/** A player marks themselves ready. Nothing waits on it — the host starts when the host
 *  decides. */
export function handleReady(socket: WebSocket, ready: boolean): void {
  const sender = senderOf(socket);
  if (!sender) return;

  setReady(sender.room, sender.presence.token, ready);
  broadcast(sender.room);
}

/** Anyone in the room may talk, host and watchers included. */
export function handleChat(socket: WebSocket, text: string): void {
  const sender = senderOf(socket);
  if (!sender) return;

  say(sender.room, sender.presence.token, text);
  broadcast(sender.room);
}

/** Deletes a room and tells everyone still in it that it is gone — each screen shows the
 *  game closed, as when the host removes it. */
export function closeRoom(roomId: string, how: RoomGone): void {
  removeRoom(roomId, how);
  const farewell = JSON.stringify({ t: 'room_removed', roomId });
  for (const [client, who] of present) {
    if (who.roomId !== roomId) continue;
    client.send(farewell);
    present.delete(client);
  }
}

/** The host closes the game for everyone. Whoever holds the role may do it — the key the
 *  creator's browser keeps is a second way in, not the only one (D-41). */
export function handleRemoveRoom(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  closeRoom(sender.room.roomId, RoomGone.host);
}

/** Walking out on purpose gives the place up: the seat is free again, and the person is
 *  gone from the room rather than sitting in it greyed out. */
export function handleLeave(socket: WebSocket): void {
  const presence = present.get(socket);
  present.delete(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  const leaving = room.members.find((member) => member.token === presence.token);
  forget(room, presence.token);
  if (leaving) pauseForMissing(room, leaving);
  commit(room);
}

/** Whether this person is in the room on some other socket right now. */
function stillHere(presence: { roomId: string; token: string }): boolean {
  for (const other of present.values()) {
    if (other.roomId === presence.roomId && other.token === presence.token) return true;
  }
  return false;
}

/** A socket that simply went away is somebody whose phone locked or whose train went into
 *  a tunnel. Their seat is held for them (D-28). An old socket found dead after its owner
 *  is already back on a new one — a phone that switched apps, reconnected, and only then
 *  had its old socket timed out — says nothing about them: they are still here (D-101). */
export function handleDisconnect(socket: WebSocket): void {
  const presence = present.get(socket);
  present.delete(socket);
  if (!presence || stillHere(presence)) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  markAway(room, presence.token);
  noteAbsence(room, presence.token);
  pauseIfStillAway(room, presence.token);
  commit(room);
}

/** The host sends somebody out, or takes away the card of somebody already gone. Not a ban —
 *  they can walk back in. */
export function handleKick(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  const { room } = sender;
  const member = room.members.find((entry) => entry.seat === seat);
  if (!member) {
    if (clearLeftSeat(room, seat)) broadcast(room);
    return;
  }

  for (const [client, who] of present) {
    if (who.token !== member.token) continue;
    client.send(JSON.stringify({ t: 'kicked', roomId: room.roomId }));
    present.delete(client);
  }

  forget(room, member.token, 'kicked');
  broadcast(room);
}
