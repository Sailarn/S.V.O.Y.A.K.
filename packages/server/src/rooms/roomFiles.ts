import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { dataDir } from '../storage/paths.ts';
import type { RoomRecord } from './room.ts';

/** Each room as a file of its own in the data folder (D-40). */

const ROOM_FILE = '.json';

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

/** Every room saved in the data folder, with when it was last written. */
export function readSavedRooms(): Array<{ room: RoomRecord; savedAt: number }> {
  const directory = roomsDir();
  let names: string[];
  try {
    names = readdirSync(directory);
  } catch {
    return [];
  }

  const saved: Array<{ room: RoomRecord; savedAt: number }> = [];
  for (const name of names) {
    if (!name.endsWith(ROOM_FILE)) continue;
    try {
      const file = join(directory, name);
      const room = JSON.parse(readFileSync(file, 'utf8')) as RoomRecord;
      saved.push({ room, savedAt: Math.floor(statSync(file).mtimeMs) });
    } catch {
      // A half-written room from a crash is skipped rather than stopping the server.
    }
  }
  return saved;
}
