import { type CreateRoom, RoomGone, type RoomListing } from '@svoyak/protocol';
import { noteError } from '../metrics/errors.ts';
import { noteGameGone } from '../metrics/gameHistory.ts';
import { forgetRoomSounds } from '../sounds/store.ts';
import { roomTtlMs } from '../storage/retention.ts';
import { pauseGame } from './game/pause.ts';
import { PauseCause } from './game/pauseTotals.ts';
import { createRoom, listingOf, type RoomRecord, viewFor } from './room.ts';
import { deleteRoomFile, restoreSavedRooms, roomsDir, saveRoom } from './roomFiles.ts';

/** Rooms live in memory — one room is one actor and all its state is right here — and are
 *  written out after every change so a server restart does not lose a game (D-40). */
const rooms = new Map<string, RoomRecord>();
let loadedFrom: string | null = null;

/** Starts the room's expiry clock when the last person goes, stops it when anyone is back. */
function trackVacancy(room: RoomRecord, now = Date.now()): void {
  if (room.members.some((member) => member.connected)) delete room.vacantSince;
  else room.vacantSince ??= now;
}

/** Writes the room out. A disk that refuses — full, or gone read-only — never stops the
 *  game: it plays on from memory, told to everyone as usual, and the stats page says why. */
function save(room: RoomRecord): void {
  try {
    saveRoom(room);
  } catch (error) {
    noteError(error);
  }
}

/** Pauses the room's game if it is running; whether it did. */
function pausedIfRunning(room: RoomRecord, at: number): boolean {
  if (!room.game || room.endedAt !== null) return false;
  return pauseGame(room.game, at, PauseCause.auto);
}

/** A room read back after a restart. Throws when it is no room the server can hold. */
function restore(room: RoomRecord, savedAt: number, now: number): void {
  // A game the server went down in the middle of — a crash, so nothing paused it — is
  // paused as of its last save: the time the server was down is not play (D-130).
  pausedIfRunning(room, savedAt);
  // Nobody is connected to a room the server has only just read back — and everyone's
  // hold on their place starts afresh from now (D-107).
  for (const member of room.members) {
    member.connected = false;
    member.awaySince = now;
  }
  trackVacancy(room, now);
  // Listed and drawn once before it is kept: one that cannot be would break the list of
  // games for everybody.
  listingOf(room);
  viewFor(room, { host: true, seat: null });
  rooms.set(room.roomId, room);
}

/** Reads rooms off disk once per data directory, so tests that point somewhere else get
 *  their own world. */
function load(): void {
  const directory = roomsDir();
  if (loadedFrom === directory) return;

  rooms.clear();
  const now = Date.now();
  restoreSavedRooms((room, savedAt) => restore(room, savedAt, now));
  loadedFrom = directory;
}

/** The server is going down cleanly: every running game is paused now and saved, for the
 *  host to resume after the restart (D-130). */
export function pauseRunningGames(now = Date.now()): void {
  load();
  for (const room of rooms.values()) {
    if (pausedIfRunning(room, now)) save(room);
  }
}

/** Who wants to know when any room changes — the game list's watchers (D-147). */
const changeListeners = new Set<() => void>();

/** Calls `listener` whenever a room is opened, changed or removed; returns what stops it. */
export function onRoomsChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

function roomsChanged(): void {
  for (const listener of changeListeners) listener();
}

export function openRoom(request: CreateRoom, packName: string): RoomRecord {
  load();
  const room = createRoom(request, packName);
  trackVacancy(room);
  rooms.set(room.roomId, room);
  save(room);
  roomsChanged();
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

/** The searchable game list (D-41). Ended games and private ones (D-152) are not offered. */
export function listRooms(query = ''): RoomListing[] {
  load();
  const needle = query.trim().toLowerCase();
  return [...rooms.values()]
    .filter((room) => room.endedAt === null && room.listed)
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

/** Rooms already removed. A timer the room had running may still fire after it went, and
 *  its change must not bring the room back — in memory or on disk. */
const removedRooms = new WeakSet<RoomRecord>();

/** Who keeps something of a room besides the store — a timer, a tally — to drop it with the
 *  room. */
const removalListeners = new Set<(roomId: string) => void>();

/** Calls `listener` with a room's id once it is removed; returns what stops it. */
export function onRoomRemoved(listener: (roomId: string) => void): () => void {
  removalListeners.add(listener);
  return () => removalListeners.delete(listener);
}

/** Whether this room has been removed — its game then moves no further, whatever timer
 *  asks it to. */
export function isRemoved(room: RoomRecord): boolean {
  return removedRooms.has(room);
}

/** Drops a room's entry from `held` once the room is removed, `release` first — a timer to
 *  clear, say. For a map kept per room outside the store. */
export function forgetWithRoom<Value>(
  held: Map<string, Value>,
  release: (value: Value) => void = () => undefined,
): void {
  onRoomRemoved((roomId) => {
    const value = held.get(roomId);
    if (value !== undefined) release(value);
    held.delete(roomId);
  });
}

export function remember(room: RoomRecord): void {
  if (isRemoved(room)) return;
  load();
  trackVacancy(room);
  rooms.set(room.roomId, room);
  save(room);
  roomsChanged();
}

/** Removing a game is the host's call, or the server owner's (D-41), or its day running out
 *  (D-162). */
export function removeRoom(roomId: string, how: RoomGone): void {
  load();
  try {
    noteGameGone(roomId, how);
  } catch {
    // The history misses a line; the room goes either way.
  }
  const room = rooms.get(roomId);
  if (room) removedRooms.add(room);
  rooms.delete(roomId);
  roomsChanged();
  forgetRoomSounds(roomId);
  deleteRoomFile(roomId);
  for (const listener of removalListeners) listener(roomId);
}

/** Deletes every room nobody has been in for a day (D-162) — its game, scores and
 *  statistics with it. Says which went. */
export function expireVacantRooms(now = Date.now()): string[] {
  load();
  const ttl = roomTtlMs();
  const expired = [...rooms.values()]
    .filter((room) => room.vacantSince !== undefined && now - room.vacantSince >= ttl)
    .map((room) => room.roomId);
  for (const roomId of expired) removeRoom(roomId, RoomGone.expired);
  return expired;
}

/** Only for tests: forget everything held in memory. */
export function resetRooms(): void {
  rooms.clear();
  loadedFrom = null;
}
