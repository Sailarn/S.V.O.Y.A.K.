import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CreateRoom, FeedEvent, Role, RoomListing } from '@svoyak/protocol';
import { forgetRoomSounds } from '../sounds/store.ts';
import { dataDir } from '../storage/paths.ts';
import {
  createRoom,
  firstFreeSeat,
  listingOf,
  type Member,
  note,
  type RoomRecord,
} from './room.ts';

/** Rooms live in memory — one room is one actor and all its state is right here — and are
 *  written out after every change so a server restart does not lose a game (D-40). */
const rooms = new Map<string, RoomRecord>();
let loadedFrom: string | null = null;

function roomsDir(): string {
  return join(dataDir(), 'rooms');
}

function fileOf(roomId: string): string {
  return join(roomsDir(), `${roomId}.json`);
}

function save(room: RoomRecord): void {
  mkdirSync(roomsDir(), { recursive: true });
  writeFileSync(fileOf(room.roomId), JSON.stringify(room, null, 2));
}

/** Reads rooms off disk once per data directory, so tests that point somewhere else get
 *  their own world. */
function load(): void {
  const directory = roomsDir();
  if (loadedFrom === directory) return;

  rooms.clear();
  loadedFrom = directory;
  let names: string[];
  try {
    names = readdirSync(directory);
  } catch {
    return;
  }

  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const room = JSON.parse(readFileSync(join(directory, name), 'utf8')) as RoomRecord;
      // Nobody is connected to a room the server has only just read back — and everyone's
      // hold on their place starts afresh from now (D-107).
      const now = Date.now();
      for (const member of room.members) {
        member.connected = false;
        member.awaySince = now;
      }
      rooms.set(room.roomId, room);
    } catch {
      // A half-written room from a crash is skipped rather than stopping the server.
    }
  }
}

export function openRoom(request: CreateRoom, packName: string): RoomRecord {
  load();
  const room = createRoom(request, packName);
  rooms.set(room.roomId, room);
  save(room);
  return room;
}

export function roomById(roomId: string): RoomRecord | undefined {
  load();
  return rooms.get(roomId);
}

export function roomByPin(pin: string): RoomRecord | undefined {
  load();
  for (const room of rooms.values()) {
    if (room.pin === pin) return room;
  }
  return undefined;
}

/** The searchable game list (D-41). Ended games are not offered. */
export function listRooms(query = ''): RoomListing[] {
  load();
  const needle = query.trim().toLowerCase();
  return [...rooms.values()]
    .filter((room) => room.endedAt === null)
    .filter((room) => needle === '' || room.name.toLowerCase().includes(needle))
    .sort((left, right) => right.createdAt - left.createdAt)
    .map(listingOf);
}

/** Every room the server holds right now, as it is. */
export function everyRoom(): RoomRecord[] {
  load();
  return [...rooms.values()];
}

/** Every room the server holds right now. */
export function roomIds(): Set<string> {
  load();
  return new Set(rooms.keys());
}

export function packsInUse(): Set<string> {
  load();
  return new Set([...rooms.values()].map((room) => room.packId));
}

export function remember(room: RoomRecord): void {
  rooms.set(room.roomId, room);
  save(room);
}

export interface Admission {
  member: Member;
  room: RoomRecord;
}

/** Puts a person in a room: back in their own seat if they have been here before,
 *  otherwise into the first free one. */
export function admit(
  room: RoomRecord,
  role: Role,
  person: { name: string; pic: string | null; token?: string },
): Admission | null {
  const returning = person.token
    ? room.members.find((member) => member.token === person.token)
    : undefined;

  if (returning) {
    const wasAway = !returning.connected;
    returning.name = person.name;
    returning.pic = person.pic;
    returning.connected = true;
    delete returning.awaySince;
    if (wasAway) note(room, { kind: 'event', who: returning.name, event: 'back' });
    remember(room);
    return { member: returning, room };
  }

  const seat = role === 'player' ? firstFreeSeat(room) : null;
  if (role === 'player' && seat === null) return null;

  const member: Member = {
    token: randomUUID(),
    role,
    seat,
    name: person.name,
    pic: person.pic,
    connected: true,
    ready: false,
  };
  room.members.push(member);
  note(room, { kind: 'event', who: member.name, event: 'joined' });
  remember(room);
  return { member, room };
}

/** A person who drops keeps what they held, in every role: a phone that locked or a laptop
 *  that slept comes back to its own seat without being asked anything (D-28). What being
 *  away does not do is hold a role shut — the room counts who is connected, so the host
 *  slot is free while nobody is sitting in it (D-43). */
export function markAway(room: RoomRecord, token: string): void {
  const member = room.members.find((entry) => entry.token === token);
  if (!member) return;

  member.connected = false;
  member.awaySince = Date.now();
  // Ready is a claim about right now. Somebody whose phone is in their pocket is not
  // ready, and the host counting them would be counting a ghost.
  member.ready = false;
  note(room, { kind: 'event', who: member.name, event: 'away' });
  remember(room);
}

/** Gives up a place entirely. A dropped player keeps their seat, but a socket that asks
 *  to join again has left the place it held. */
export function forget(
  room: RoomRecord,
  token: string,
  /** What the room should say about it. `null` for a departure nobody needs told about,
   *  such as changing role, which is one person leaving and arriving in one breath. */
  event: FeedEvent | null = 'left',
): void {
  const leaving = room.members.find((member) => member.token === token);
  room.members = room.members.filter((member) => member.token !== token);
  if (leaving && event) note(room, { kind: 'event', who: leaving.name, event });
  remember(room);
}

/** A player's own signal that they are ready. Nobody else's to set. */
export function setReady(room: RoomRecord, token: string, ready: boolean): void {
  const member = room.members.find((entry) => entry.token === token);
  if (member?.role !== 'player') return;

  member.ready = ready;
  remember(room);
}

export function say(room: RoomRecord, token: string, text: string): void {
  const member = room.members.find((entry) => entry.token === token);
  if (!member) return;

  note(room, { kind: 'chat', who: member.name, text });
  remember(room);
}

/** Removing a game is the host's call, or the server owner's (D-41). */
export function removeRoom(roomId: string): void {
  load();
  rooms.delete(roomId);
  forgetRoomSounds(roomId);
  try {
    rmSync(fileOf(roomId), { force: true });
  } catch {
    // The room is gone from memory either way.
  }
}

/** Only for tests: forget everything held in memory. */
export function resetRooms(): void {
  rooms.clear();
  loadedFrom = null;
}
