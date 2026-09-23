import type { Role, ServerMessage } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { readPack } from '../../packs/serve.ts';
import { type RoomRecord, viewOf } from '../room.ts';
import { remember, roomById } from '../store.ts';

/** Who is on the other end of a socket, once they have been let in. */
export interface Presence {
  roomId: string;
  token: string;
  role: Role;
}

export const present = new Map<WebSocket, Presence>();

export function send(socket: WebSocket, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

/** Everyone in a room sees the same room, so a change is told to all of them at once. */
export function broadcast(room: RoomRecord): void {
  const message: ServerMessage = { t: 'room', room: viewOf(room) };
  const payload = JSON.stringify(message);
  for (const [socket, presence] of present) {
    if (presence.roomId === room.roomId) socket.send(payload);
  }
}

/** Saves a change and tells the whole room about it. */
export function commit(room: RoomRecord): void {
  remember(room);
  broadcast(room);
}

/** Who sent this and the room they are in — null for a socket that was never let in, a
 *  room that is gone, or, when `role` is given, anyone who does not hold that role. */
export function senderOf(
  socket: WebSocket,
  role?: Role,
): { presence: Presence; room: RoomRecord } | null {
  const presence = present.get(socket);
  if (!presence || (role !== undefined && presence.role !== role)) return null;

  const room = roomById(presence.roomId);
  return room ? { presence, room } : null;
}

/** The seat this person sits in, or null for the host, a watcher, or somebody no longer
 *  in the room. */
export function seatOf(room: RoomRecord, presence: Presence): number | null {
  return room.members.find((member) => member.token === presence.token)?.seat ?? null;
}

/** The name this person goes by in the room — for feed lines about what they did. */
export function nameOf(room: RoomRecord, presence: Presence): string {
  return room.members.find((member) => member.token === presence.token)?.name ?? '';
}

/** The picker, or the host acting for them — the same as SIGame's own board, where either
 *  hand may touch it. */
export function isPickerOrHost(room: RoomRecord, presence: Presence): boolean {
  if (presence.role === 'host') return true;
  const seat = seatOf(room, presence);
  return seat !== null && seat === room.game?.pickerSeat;
}

/** The room's pack, read off disk — null when it cannot be read right now, in which case
 *  nothing changes and whoever asked can simply ask again. */
export async function packOf(room: RoomRecord): Promise<Pack | null> {
  try {
    return await readPack(room.packId);
  } catch {
    return null;
  }
}
