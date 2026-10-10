import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { pack } from './game/fixture.ts';
import { startGameRecord } from './game/record.ts';
import type { RoomRecord } from './room.ts';
import { roomWith } from './roomFixture.ts';
import { pauseRunningGames, remember, resetRooms, roomById } from './store.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-store-'));
/** A save's time on disk: whole seconds, as a file's modification time keeps it. */
const SAVED_AT = Date.UTC(2026, 9, 10, 18, 0, 0);
let tests = 0;

function roomsDir(): string {
  return join(workspace, String(tests), 'rooms');
}

/** A room as a save on disk, written at `SAVED_AT`. */
function onDisk(room: RoomRecord): void {
  mkdirSync(roomsDir(), { recursive: true });
  const file = join(roomsDir(), `${room.roomId}.json`);
  writeFileSync(file, JSON.stringify(room));
  utimesSync(file, SAVED_AT / 1000, SAVED_AT / 1000);
}

function running(overrides: Partial<RoomRecord> = {}): RoomRecord {
  return roomWith([], { game: startGameRecord(pack, [1]), startedAt: 1, ...overrides });
}

beforeEach(() => {
  tests += 1;
  process.env.SVOYAK_DATA_DIR = join(workspace, String(tests));
  resetRooms();
});

afterAll(() => {
  rmSync(workspace, { recursive: true, force: true });
});

describe('saving a room', () => {
  it('leaves only the room’s own file behind, never a temporary one', () => {
    const room = running();

    remember(room);

    expect(readdirSync(roomsDir())).toEqual([`${room.roomId}.json`]);
  });

  it('reads the rooms back past a half-written save left by a crash', () => {
    const room = running();
    onDisk(room);
    writeFileSync(join(roomsDir(), `${room.roomId}.json.tmp`), '{"roomId": "half');

    const read = roomById(room.roomId);

    expect(read?.roomId).toBe(room.roomId);
  });
});

describe('a restart', () => {
  it('finds a game that was running paused as of its last save', () => {
    const room = running();
    onDisk(room);

    const read = roomById(room.roomId);

    expect(read?.game?.pausedSince).toBe(SAVED_AT);
  });

  it('leaves a game not started, a finished one and one already paused as they were', () => {
    const lobby = roomWith([]);
    const finished = running({ endedAt: 2 });
    const paused = running();
    if (paused.game) paused.game.pausedSince = 5;
    for (const room of [lobby, finished, paused]) onDisk(room);

    const read = [lobby, finished, paused].map((room) => roomById(room.roomId)?.game?.pausedSince);

    expect(read).toEqual([undefined, null, 5]);
  });

  it('pauses the running games when the server shuts down, and the pause is saved', () => {
    const room = running();
    remember(room);

    pauseRunningGames(SAVED_AT + 60_000);
    resetRooms();
    const read = roomById(room.roomId);

    expect(read?.game?.pausedSince).toBe(SAVED_AT + 60_000);
  });
});
