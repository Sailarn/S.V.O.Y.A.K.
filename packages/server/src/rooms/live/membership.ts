import type { WebSocket } from 'ws';
import { forget, markAway, removeRoom, roomById, say, setReady } from '../store.ts';
import { pauseForMissingPlayer } from './pause.ts';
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

/** The host closes the game for everyone. Whoever holds the role may do it — the key the
 *  creator's browser keeps is a second way in, not the only one (D-41). */
export function handleRemoveRoom(socket: WebSocket): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  const { roomId } = sender.room;
  removeRoom(roomId);
  const farewell = JSON.stringify({ t: 'room_removed', roomId });
  for (const [client, who] of present) {
    if (who.roomId !== roomId) continue;
    client.send(farewell);
    present.delete(client);
  }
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
  if (leaving?.seat != null) pauseForMissingPlayer(room, leaving.name);
  commit(room);
}

/** A socket that simply went away is somebody whose phone locked or whose train went into
 *  a tunnel. Their seat is held for them (D-28). */
export function handleDisconnect(socket: WebSocket): void {
  const presence = present.get(socket);
  present.delete(socket);
  if (!presence) return;

  const room = roomById(presence.roomId);
  if (!room) return;

  markAway(room, presence.token);
  const dropped = room.members.find((member) => member.token === presence.token);
  if (dropped?.seat != null) pauseForMissingPlayer(room, dropped.name);
  commit(room);
}

/** The host sends somebody out. Not a ban — they can walk back in. */
export function handleKick(socket: WebSocket, seat: number): void {
  const sender = senderOf(socket, 'host');
  if (!sender) return;

  const { room } = sender;
  const member = room.members.find((entry) => entry.seat === seat);
  if (!member) return;

  for (const [client, who] of present) {
    if (who.token !== member.token) continue;
    client.send(JSON.stringify({ t: 'kicked', roomId: room.roomId }));
    present.delete(client);
  }

  forget(room, member.token, 'kicked');
  broadcast(room);
}
