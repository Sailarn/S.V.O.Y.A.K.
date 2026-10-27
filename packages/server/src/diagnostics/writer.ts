import { existsSync, readdirSync, rmSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { dataDir } from '../storage/paths.ts';

/** How often what was noted is written out: often enough to lose little to a crash, rarely
 *  enough that the disk is touched once a second at most. */
const FLUSH_MS = 1_000;

export function roomLogDir(): string {
  return join(dataDir(), 'logs', 'rooms');
}

/** Deletes the logs of rooms that are gone (D-162): a room's log goes with the room. */
export function sweepRoomLogs(liveRooms: Set<string>): void {
  if (!existsSync(roomLogDir())) return;
  for (const name of readdirSync(roomLogDir())) {
    const roomId = name.replace(/\.jsonl$/, '');
    if (!liveRooms.has(roomId)) rmSync(join(roomLogDir(), name), { force: true });
  }
}

/** One room's log, a line of JSON per thing noted (D-137). */
export interface RoomLogs {
  note: (roomId: string, entry: Record<string, unknown>) => void;
  /** Writes out what is still held, and stops. */
  stop: () => Promise<void>;
}

/** Notes are held in memory and appended once a second, each room to its own file. Nothing
 *  here can throw into the game: a line that cannot be made or written is dropped. */
export function createRoomLogs(): RoomLogs {
  const held = new Map<string, string[]>();
  let writing: Promise<void> = Promise.resolve();

  const flush = (): Promise<void> => {
    const batch = [...held.entries()];
    held.clear();
    writing = writing
      .then(async () => {
        if (batch.length === 0) return;
        await mkdir(roomLogDir(), { recursive: true });
        for (const [roomId, lines] of batch) {
          await appendFile(join(roomLogDir(), `${roomId}.jsonl`), lines.join(''));
        }
      })
      .catch(() => undefined);
    return writing;
  };
  const timer = setInterval(() => void flush(), FLUSH_MS);
  timer.unref();

  return {
    note: (roomId, entry) => {
      try {
        const line = `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`;
        const lines = held.get(roomId) ?? [];
        lines.push(line);
        held.set(roomId, lines);
      } catch {
        // A note that cannot be put into words is not worth the game's time.
      }
    },
    stop: () => {
      clearInterval(timer);
      return flush();
    },
  };
}
