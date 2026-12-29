import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { noteError } from '../metrics/errors.ts';
import { dataDir } from '../storage/paths.ts';
import { roomTtlMs } from '../storage/retention.ts';
import type { RoomRecord } from './room.ts';

/** Each room as a file of its own in the data folder (D-40). */

const ROOM_FILE = '.json';
/** Added to the name of a file that could not be read back as a room. */
const SET_ASIDE = '.bad';

export function roomsDir(): string {
  return join(dataDir(), 'rooms');
}

function fileOf(roomId: string): string {
  return join(roomsDir(), `${roomId}${ROOM_FILE}`);
}

/** Written beside the room's file and moved over it: a crash mid-write leaves the last
 *  save whole, never half of one (D-130). */
export function saveRoom(room: RoomRecord): void {
  mkdirSync(roomsDir(), { recursive: true });
  const file = fileOf(room.roomId);
  const written = `${file}.tmp`;
  // Without indentation: a game's state is written on every move, and nobody reads it by eye.
  writeFileSync(written, JSON.stringify(room));
  renameSync(written, file);
}

export function deleteRoomFile(roomId: string): void {
  try {
    rmSync(fileOf(roomId), { force: true });
  } catch {
    // The room is gone from memory either way.
  }
}

/** The saved rooms' files; none before the first room. */
function savedRoomFiles(): string[] {
  try {
    return readdirSync(roomsDir()).filter((name) => name.endsWith(ROOM_FILE));
  } catch {
    return [];
  }
}

function roomIn(text: string, name: string): RoomRecord {
  const room = JSON.parse(text) as RoomRecord | null;
  if (typeof room !== 'object' || room === null || `${room.roomId}${ROOM_FILE}` !== name) {
    throw new Error(`${name} does not hold the room it is named after`);
  }
  return room;
}

/** Out of the way under a name of its own, so the next start does not meet it again, and
 *  whoever looks into it still has it (`sweepSetAside`). */
function setAside(name: string): void {
  const file = join(roomsDir(), name);
  try {
    renameSync(file, `${file}${SET_ASIDE}`);
  } catch (error) {
    noteError(error);
  }
}

/** A room's file as it was last written; null when the disk would not give it. That is the
 *  disk's trouble, not the file's: it is noted, and the file stays for the next start. */
function readSave(name: string): { text: string; savedAt: number } | null {
  try {
    const file = join(roomsDir(), name);
    return { text: readFileSync(file, 'utf8'), savedAt: Math.floor(statSync(file).mtimeMs) };
  } catch (error) {
    noteError(error);
    return null;
  }
}

/** Reads every saved room and hands it to `restore`, with when it was last written. A file
 *  that holds no room, or one `restore` cannot take, is noted and set aside: it costs nobody
 *  else their game. */
export function restoreSavedRooms(restore: (room: RoomRecord, savedAt: number) => void): void {
  for (const name of savedRoomFiles()) {
    const save = readSave(name);
    if (save === null) continue;
    try {
      restore(roomIn(save.text, name), save.savedAt);
    } catch (error) {
      noteError(new Error(`Saved room set aside: ${name}`, { cause: error }));
      setAside(name);
    }
  }
}

/** Deletes the files set aside a room's day ago: nothing of a game is kept longer (D-162). */
export function sweepSetAside(now = Date.now()): void {
  if (!existsSync(roomsDir())) return;
  for (const name of readdirSync(roomsDir())) {
    if (!name.endsWith(SET_ASIDE)) continue;
    const file = join(roomsDir(), name);
    // Its last change is the renaming; what is in it was written before.
    if (now - statSync(file).ctimeMs >= roomTtlMs()) rmSync(file, { force: true });
  }
}
