import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import {
  type CreatedRoom,
  type CreateRoom,
  parseServerMessage,
  ROOMS_PATH,
  type Role,
  type RoomList,
  type ServerMessage,
} from '@svoyak/protocol';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { importPack } from '../packs/import.ts';
import { createSvoyakServer, type SvoyakServer } from '../server.ts';
import { resetRooms } from './store.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-rooms-'));
let server: SvoyakServer;
let base: string;
let packId: string;

function buildArchive(): Buffer {
  const build = mkdtempSync(join(tmpdir(), 'svoyak-build-'));
  writeFileSync(join(build, 'content.xml'), SAMPLE_PACK_XML);
  execFileSync('zip', ['-q', '-r', join(build, 'pack.siq'), 'content.xml'], { cwd: build });
  return readFileSync(join(build, 'pack.siq'));
}

async function createRoom(overrides: Partial<CreateRoom> = {}): Promise<CreatedRoom> {
  const body: CreateRoom = {
    name: 'Гра у четвер',
    packId,
    players: 2,
    rules: { answerSeconds: 25, falseStart: true, penalty: true, automatic: false },
    ...overrides,
  };
  const response = await fetch(`${base}${ROOMS_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  expect(response.status).toBe(201);
  return (await response.json()) as CreatedRoom;
}

/** Opens a socket, skips the welcome, and hands back a reader for what follows. */
async function connect() {
  const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`);
  const inbox: ServerMessage[] = [];
  socket.on('message', (raw) => {
    const message = parseServerMessage(String(raw));
    if (message) inbox.push(message);
  });
  await new Promise((resolve) => socket.once('open', resolve));

  /** Waits for a message of this kind, optionally for one that says something in
   *  particular — a room's state is broadcast more than once. */
  const next = async <T extends ServerMessage['t']>(
    type: T,
    matches: (message: Extract<ServerMessage, { t: T }>) => boolean = () => true,
  ) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const found = inbox
        .filter((message): message is Extract<ServerMessage, { t: T }> => message.t === type)
        .find(matches);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`no ${type} arrived`);
  };

  const join = (roomId: string, role: Role, extra: Record<string, unknown> = {}) =>
    socket.send(JSON.stringify({ t: 'join', roomId, role, name: 'Оксана', pic: null, ...extra }));

  return { socket, next, join, close: () => socket.close() };
}

beforeAll(async () => {
  process.env.SVOYAK_DATA_DIR = workspace;
  resetRooms();
  ({ packId } = await importPack('sample.siq', Readable.from(buildArchive())));

  server = createSvoyakServer();
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await server.close();
  rmSync(workspace, { recursive: true, force: true });
});

describe('creating a room', () => {
  it('answers with a pin and a host key', async () => {
    const room = await createRoom();

    expect(room.pin).toMatch(/^\d{6}$/);
    expect(room.roomId).not.toBe('');
    expect(room.hostKey).not.toBe('');
  });

  it('refuses a pack the server does not have', async () => {
    const response = await fetch(`${base}${ROOMS_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'X',
        packId: '0'.repeat(64),
        players: 2,
        rules: { answerSeconds: 25, falseStart: true, penalty: true, automatic: false },
      }),
    });

    expect(response.status).toBe(404);
  });
});

describe('the game list', () => {
  it('finds a room by part of its name and never leaks the password', async () => {
    await createRoom({ name: 'Вечір п’ятниці', password: 'secret' });

    const response = await fetch(`${base}${ROOMS_PATH}?q=п’ятниц`);
    const body = (await response.json()) as RoomList;

    expect(body.rooms.map((room) => room.name)).toContain('Вечір п’ятниці');
    expect(body.rooms.find((room) => room.name === 'Вечір п’ятниці')?.locked).toBe(true);
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('finds a room by its pin', async () => {
    const room = await createRoom({ name: 'За кодом' });

    const response = await fetch(`${base}/api/rooms/by-pin/${room.pin}`);

    expect(await response.json()).toMatchObject({ roomId: room.roomId, name: 'За кодом' });
  });
});

describe('joining', () => {
  it('asks even the person who set the password for it', async () => {
    const room = await createRoom({ password: 'secret' });
    const creator = await connect();

    creator.join(room.roomId, 'host');
    expect((await creator.next('join_refused')).reason).toBe('wrong_password');

    const withPassword = await connect();
    withPassword.join(room.roomId, 'host', { password: 'secret' });
    const joined = await withPassword.next('joined');

    expect(joined.role).toBe('host');
    expect(joined.seat).toBeNull();
    creator.close();
    withPassword.close();
  });

  it('gives a player a seat and tells everyone else', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');

    const player = await connect();
    player.join(room.roomId, 'player');
    const joined = await player.next('joined');
    const seenByHost = await host.next('room', (message) => message.room.seats.length === 1);

    expect(joined.seat).toBe(1);
    expect(seenByHost.room.seats[0]).toMatchObject({ seat: 1, name: 'Оксана' });
    host.close();
    player.close();
  });

  it('lets a player in on the code alone, password or not', async () => {
    const room = await createRoom({ password: 'secret' });
    const client = await connect();

    client.join(room.roomId, 'player', { pin: room.pin });

    expect((await client.next('joined')).seat).toBe(1);
    client.close();
  });

  it('still asks the password of someone who knows the code but wants to host', async () => {
    const room = await createRoom({ password: 'secret' });
    const client = await connect();

    client.join(room.roomId, 'host', { pin: room.pin });

    expect((await client.next('join_refused')).reason).toBe('wrong_password');
    client.close();
  });

  it('says the role is taken, not that the password is wrong', async () => {
    const room = await createRoom({ password: 'secret' });
    const host = await connect();
    host.join(room.roomId, 'host', { password: 'secret' });
    await host.next('joined');

    const other = await connect();
    other.join(room.roomId, 'host', { password: 'secret' });

    expect((await other.next('join_refused')).reason).toBe('role_taken');
    host.close();
    other.close();
  });

  it('asks for the password when a player reaches for the host role', async () => {
    const room = await createRoom({ password: 'secret' });
    const player = await connect();
    player.join(room.roomId, 'player', { pin: room.pin });
    const seated = await player.next('joined');

    // The code let them into a seat; it does not make them the host.
    player.join(room.roomId, 'host', { token: seated.token });

    expect((await player.next('join_refused')).reason).toBe('wrong_password');
    player.close();
  });

  it('turns away a wrong password', async () => {
    const room = await createRoom({ password: 'secret' });
    const client = await connect();

    client.join(room.roomId, 'player', { password: 'nope' });

    expect((await client.next('join_refused')).reason).toBe('wrong_password');
    client.close();
  });

  it('turns away a player when every seat is taken', async () => {
    const room = await createRoom({ players: 2 });
    const seated = await Promise.all([connect(), connect()]);
    for (const client of seated) {
      client.join(room.roomId, 'player');
      await client.next('joined');
    }

    const late = await connect();
    late.join(room.roomId, 'player');

    expect((await late.next('join_refused')).reason).toBe('room_full');
    for (const client of [...seated, late]) client.close();
  });

  it('asks for the password again after someone walked out', async () => {
    const room = await createRoom({ password: 'secret' });
    const first = await connect();
    first.join(room.roomId, 'player', { password: 'secret' });
    const joined = await first.next('joined');
    first.close();

    // The token restores who they are; it is not a way past the password.
    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });

    expect((await again.next('join_refused')).reason).toBe('wrong_password');
    again.close();
  });

  it('puts a returning player back in their own seat', async () => {
    const room = await createRoom();
    const first = await connect();
    first.join(room.roomId, 'player');
    const joined = await first.next('joined');
    first.close();

    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });
    const back = await again.next('joined');

    expect(back.seat).toBe(joined.seat);
    again.close();
  });

  it('frees the host slot when the host leaves', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    host.close();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const other = await connect();
    other.join(room.roomId, 'host');
    const joined = await other.next('joined');

    expect(joined.role).toBe('host');
    other.close();
  });

  it('says plainly when there is no such room', async () => {
    const client = await connect();

    client.join('nope', 'player');

    expect((await client.next('join_refused')).reason).toBe('no_such_room');
    client.close();
  });
});

describe('leaving and being sent out', () => {
  it('frees the seat when somebody walks out on purpose', async () => {
    const room = await createRoom({ players: 3 });
    const client = await connect();
    client.join(room.roomId, 'player');
    await client.next('joined');

    client.socket.send(JSON.stringify({ t: 'leave' }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
    expect(list.rooms.find((entry) => entry.roomId === room.roomId)?.players).toBe(0);
    client.close();
  });

  it('holds the seat of somebody whose connection simply went away', async () => {
    const room = await createRoom({ players: 3 });
    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    await watcher.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.close();
    const seen = await watcher.next('room', (message) => message.room.seats[0]?.away === true);

    expect(seen.room.seats).toHaveLength(1);
    watcher.close();
  });

  it('lets the host send a player out, and tells them', async () => {
    const room = await createRoom({ players: 3 });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    const seated = await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'kick', seat: seated.seat }));
    const told = await player.next('kicked');

    expect(told.roomId).toBe(room.roomId);
    const after = await host.next('room', (message) => message.room.seats.length === 0);
    expect(after.room.seats).toEqual([]);
    host.close();
    player.close();
  });

  it('ignores a player trying to send somebody else out', async () => {
    const room = await createRoom({ players: 3 });
    const first = await connect();
    first.join(room.roomId, 'player');
    const seated = await first.next('joined');
    const second = await connect();
    second.join(room.roomId, 'player');
    await second.next('joined');

    second.socket.send(JSON.stringify({ t: 'kick', seat: seated.seat }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
    expect(list.rooms.find((entry) => entry.roomId === room.roomId)?.players).toBe(2);
    first.close();
    second.close();
  });
});

describe('starting', () => {
  it('only moves when the host says so', async () => {
    const room = await createRoom();
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'start' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const beforeStart = await fetch(`${base}${ROOMS_PATH}`).then(
      (r) => r.json() as Promise<RoomList>,
    );
    expect(beforeStart.rooms.find((entry) => entry.roomId === room.roomId)?.startedAt).toBeNull();

    host.socket.send(JSON.stringify({ t: 'start' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const after = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);

    expect(after.rooms.find((entry) => entry.roomId === room.roomId)?.startedAt).not.toBeNull();
    host.close();
    player.close();
  });

  it('never gives one socket two seats, however often it asks', async () => {
    const room = await createRoom({ players: 4 });
    const client = await connect();

    client.join(room.roomId, 'player');
    await client.next('joined');
    client.join(room.roomId, 'player');
    await new Promise((resolve) => setTimeout(resolve, 60));

    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
    expect(list.rooms.find((entry) => entry.roomId === room.roomId)?.players).toBe(1);
    client.close();
  });
});

describe('removing a game', () => {
  it('lets whoever holds the host role close it, and tells everyone', async () => {
    const room = await createRoom({ name: 'Закрити' });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'remove_room' }));
    const told = await player.next('room_removed');

    expect(told.roomId).toBe(room.roomId);
    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
    expect(list.rooms.map((entry) => entry.roomId)).not.toContain(room.roomId);
    host.close();
    player.close();
  });

  it('ignores a player asking to close the game', async () => {
    const room = await createRoom({ name: 'Не закривати' });
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'remove_room' }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
    expect(list.rooms.map((entry) => entry.roomId)).toContain(room.roomId);
    player.close();
  });

  it('takes the host key, and nothing else', async () => {
    const room = await createRoom({ name: 'Прибрати' });

    const refused = await fetch(`${base}${ROOMS_PATH}/${room.roomId}`, { method: 'DELETE' });
    expect(refused.status).toBe(403);

    const removed = await fetch(`${base}${ROOMS_PATH}/${room.roomId}`, {
      method: 'DELETE',
      headers: { 'x-host-key': room.hostKey },
    });
    expect(removed.status).toBe(204);

    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
    expect(list.rooms.map((entry) => entry.roomId)).not.toContain(room.roomId);
  });

  it('tells a client asking about a game that is gone', async () => {
    const room = await createRoom();
    await fetch(`${base}${ROOMS_PATH}/${room.roomId}`, {
      method: 'DELETE',
      headers: { 'x-host-key': room.hostKey },
    });

    const response = await fetch(`${base}${ROOMS_PATH}/${room.roomId}`);

    expect(response.status).toBe(404);
  });
});
