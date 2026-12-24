import type { FeedEntry, Role, ServerMessage } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import type { WebSocket } from 'ws';
import { noteRoomSent } from '../../metrics/perRoom.ts';
import { readPack } from '../../packs/serve.ts';
import type { Viewer } from '../game/privacy.ts';
import { noteQuestion } from '../questionLines.ts';
import { type RoomRecord, viewFor } from '../room.ts';
import { forgetWithRoom, isRemoved, remember, roomById } from '../store.ts';
import { noteUnscored } from '../unscored.ts';
import { syncAutoClock } from './autoClock.ts';
import { syncAutoPass } from './autoPass.ts';
import { tellCommitted } from './commitWatch.ts';
import { syncModulePause } from './moduleClock.ts';
import { syncPickClock } from './pickClock.ts';
import { syncReadingClock } from './readingClock.ts';
import { syncStepClock } from './stepClock.ts';
import { updatePayload, type ViewBuild, viewBuild, wholeRoomPayload } from './viewSync.ts';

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

/** How this person sees the room: as the host, or from their own seat (D-71). */
export function viewerOf(room: RoomRecord, presence: Presence): Viewer {
  return { host: presence.role === 'host', seat: seatOf(room, presence) };
}

/** Each room's feed lines as the last update carried them, by id: what the screens hold. */
const feedSent = new Map<string, Map<string, string>>();
forgetWithRoom(feedSent);

/** The feed lines new or changed since the room's last update (D-133), and those lines
 *  remembered as sent. A screen that came in since then got the whole feed with `joined`. */
function feedSinceLastUpdate(room: RoomRecord): FeedEntry[] {
  const sent = feedSent.get(room.roomId);
  const now = new Map((room.feed ?? []).map((entry) => [entry.id, JSON.stringify(entry)]));
  feedSent.set(room.roomId, now);
  return (room.feed ?? []).filter((entry) => sent?.get(entry.id) !== now.get(entry.id));
}

/** A change is told to everyone in the room at once — each in the view they may see, which
 *  differs only in what the seats hold privately, so one view is built per viewer. Of the
 *  feed, only what changed goes (D-133); of the view, only what differs from the one each
 *  screen holds (D-206). */
export function broadcast(room: RoomRecord): void {
  const feedJson = JSON.stringify(feedSinceLastUpdate(room));
  const builds = new Map<string, ViewBuild>();
  for (const [socket, presence] of present) {
    if (presence.roomId !== room.roomId) continue;
    const viewer = viewerOf(room, presence);
    const key = `${viewer.host}:${viewer.seat}`;
    let build = builds.get(key);
    if (build === undefined) {
      const { feed: _whole, ...view } = viewFor(room, viewer);
      build = viewBuild(view);
      builds.set(key, build);
    }
    const payload = updatePayload(socket, build, feedJson);
    if (payload === null) continue;
    socket.send(payload);
    noteRoomSent(room.roomId, payload.length);
  }
}

/** The whole room again, for a screen that lost track of its patches (D-206) — the whole
 *  feed with it, since it may have missed lines too. */
export function resyncRoom(socket: WebSocket): void {
  const presence = present.get(socket);
  const room = presence ? roomById(presence.roomId) : undefined;
  if (!presence || !room) return;
  const { feed, ...view } = viewFor(room, viewerOf(room, presence));
  const payload = wholeRoomPayload(socket, viewBuild(view), JSON.stringify(feed));
  socket.send(payload);
  noteRoomSent(room.roomId, payload.length);
}

/** Saves a change and tells the whole room about it — the picker's clock and the question's
 *  steps brought in line with it first. */
export function commit(room: RoomRecord): void {
  // A timer the room had running, firing after the room was removed: nothing to save, nobody
  // to tell, and no clock to start again.
  if (isRemoved(room)) return;
  // Every way a question comes up or ends passes through here: one place for its heading,
  // and to see it ended unscored.
  noteQuestion(room);
  noteUnscored(room);
  syncStepClock(room);
  syncReadingClock(room);
  syncPickClock(room);
  syncAutoClock(room);
  syncModulePause(room);
  syncAutoPass(room);
  remember(room);
  broadcast(room);
  tellCommitted(room);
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
