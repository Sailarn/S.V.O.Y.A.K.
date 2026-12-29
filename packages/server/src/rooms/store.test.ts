import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RoomGone } from '@svoyak/protocol';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { recentErrors } from '../metrics/errors.ts';
import { pack } from './game/fixture.ts';
import { startGameRecord } from './game/record.ts';
import type { RoomRecord } from './room.ts';
import { sweepSetAside } from './roomFiles.ts';
import { member, roomWith } from './roomFixture.ts';
import {
  expireVacantRooms,
  forgetWithRoom,
  isRemoved,
  onRoomRemoved,
  pauseRunningGames,
  remember,
  removeRoom,
  resetRooms,
  roomById,
  roomIds,
} from './store.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-store-'));
/** A save's time on disk: whole seconds, as a file's modification time keeps it. */
const SAVED_AT = Date.UTC(2026, 9, 10, 18, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;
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

  it('keeps the game in memory, and notes why, when the disk refuses the save', () => {
    const notAFolder = join(workspace, `file-${tests}`);
    writeFileSync(notAFolder, '');
    process.env.SVOYAK_DATA_DIR = notAFolder;
    const room = running();
    const errorsBefore = recentErrors().total;

    remember(room);

    expect(roomById(room.roomId)).toBe(room);
    expect(recentErrors().total).toBe(errorsBefore + 1);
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

describe('a saved room that cannot be read back', () => {
  /** Sorted before any other room's file, so it is met first. */
  const DAMAGED = '00000000-0000-0000-0000-000000000000';

  function damaged(text: string): void {
    mkdirSync(roomsDir(), { recursive: true });
    writeFileSync(join(roomsDir(), `${DAMAGED}.json`), text);
  }

  it.each([
    ['a room of another shape', JSON.stringify({ roomId: DAMAGED })],
    ['no room at all', 'null'],
    ['half a file', '{"roomId": "half'],
    ['another room’s', JSON.stringify(roomWith([]))],
    [
      'a room whose people are not people',
      JSON.stringify(roomWith([null as never], { roomId: DAMAGED })),
    ],
  ])('loses nobody else’s game: %s', (_what, text) => {
    const rooms = [running(), running()];
    damaged(text);
    for (const room of rooms) onDisk(room);

    const read = roomIds();

    expect(read).toEqual(new Set(rooms.map((room) => room.roomId)));
  });

  it('is set aside and noted once, not met again at the next start', () => {
    damaged('null');
    const errorsBefore = recentErrors().total;

    roomIds();
    resetRooms();
    roomIds();

    expect(readdirSync(roomsDir())).toEqual([`${DAMAGED}.json.bad`]);
    expect(recentErrors().total).toBe(errorsBefore + 1);
  });

  it('is deleted once a room’s day has passed, as any room is', () => {
    damaged('null');
    roomIds();

    sweepSetAside(Date.now() + DAY_MS - 60_000);
    const inside = readdirSync(roomsDir());
    sweepSetAside(Date.now() + DAY_MS + 60_000);

    expect(inside).toHaveLength(1);
    expect(readdirSync(roomsDir())).toEqual([]);
  });
});

describe('expiring rooms', () => {
  it('deletes a room nobody has been in for a day, its save with it', () => {
    const room = roomWith([member({ connected: false })]);
    remember(room);

    const expired = expireVacantRooms(Date.now() + DAY_MS);

    expect(expired).toEqual([room.roomId]);
    expect(roomById(room.roomId)).toBeUndefined();
    expect(existsSync(join(roomsDir(), `${room.roomId}.json`))).toBe(false);
  });

  it('keeps a room somebody is in, however long it has been', () => {
    remember(roomWith([member({ connected: true })]));

    expect(expireVacantRooms(Date.now() + DAY_MS * 10)).toEqual([]);
  });

  it('keeps an empty room inside its day', () => {
    remember(roomWith([]));

    expect(expireVacantRooms(Date.now() + DAY_MS - 60_000)).toEqual([]);
  });

  it('stops the clock when somebody comes back', () => {
    const away = member({ connected: false });
    const room = roomWith([away], { vacantSince: SAVED_AT });

    away.connected = true;
    remember(room);

    expect(room.vacantSince).toBeUndefined();
  });

  it('starts the clock at a restart for a room people were in', () => {
    const room = roomWith([member({ connected: true })]);
    onDisk(room);
    const before = Date.now();

    const read = roomById(room.roomId);

    expect(read?.vacantSince).toBeGreaterThanOrEqual(before);
  });

  it('keeps an empty room’s clock across a restart', () => {
    const room = roomWith([], { vacantSince: SAVED_AT });
    onDisk(room);

    expect(roomById(room.roomId)?.vacantSince).toBe(SAVED_AT);
  });
});

describe('removing a room', () => {
  it('stays removed when a change made after it comes in late — a timer that was already running', () => {
    const room = running();
    remember(room);
    removeRoom(room.roomId, RoomGone.host);

    remember(room);

    expect(roomById(room.roomId)).toBeUndefined();
    expect(existsSync(join(roomsDir(), `${room.roomId}.json`))).toBe(false);
    expect(isRemoved(room)).toBe(true);
  });

  it('tells whoever keeps something of the room that it is gone', () => {
    const room = running();
    remember(room);
    const removed: string[] = [];
    const stop = onRoomRemoved((roomId) => removed.push(roomId));

    removeRoom(room.roomId, RoomGone.host);
    stop();

    expect(removed).toEqual([room.roomId]);
  });

  it('drops what a module keeps for the room, releasing it first', () => {
    const room = running();
    remember(room);
    const kept = new Map([
      [room.roomId, 'timer'],
      ['other-room', 'its timer'],
    ]);
    const released: string[] = [];
    forgetWithRoom(kept, (value) => released.push(value));

    removeRoom(room.roomId, RoomGone.host);

    expect([...kept.keys()]).toEqual(['other-room']);
    expect(released).toEqual(['timer']);
  });
});
