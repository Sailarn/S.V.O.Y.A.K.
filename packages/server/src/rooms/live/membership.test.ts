import { ROOMS_PATH } from '@svoyak/protocol';
import { describe, expect, it } from 'vitest';
import { base, connect, createRoom, fetchRoomList, useLiveServer } from './harness.ts';

useLiveServer();

describe('leaving and being sent out', () => {
  it('frees the seat when somebody walks out on purpose', async () => {
    const room = await createRoom({ players: 3 });
    const client = await connect();
    client.join(room.roomId, 'player');
    await client.next('joined');

    client.socket.send(JSON.stringify({ t: 'leave' }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    const list = await fetchRoomList();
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

  it('keeps a player who is already back on a new connection when the old one dies', async () => {
    const room = await createRoom({ players: 3 });
    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    await watcher.next('joined');
    const before = await connect();
    before.join(room.roomId, 'player');
    const { token } = await before.next('joined');
    const after = await connect();
    after.join(room.roomId, 'player', { token });
    await after.next('joined');

    before.socket.close();
    // Nothing is broadcast when nothing changes: give the server time to see the close.
    await new Promise((resolve) => setTimeout(resolve, 100));
    watcher.socket.send(JSON.stringify({ t: 'chat', text: 'settled' }));
    const seen = await watcher.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'settled'),
    );

    expect(seen.room.seats).toHaveLength(1);
    expect(seen.room.seats[0]?.away).toBe(false);
    watcher.close();
    after.close();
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

    const list = await fetchRoomList();
    expect(list.rooms.find((entry) => entry.roomId === room.roomId)?.players).toBe(2);
    first.close();
    second.close();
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
    const list = await fetchRoomList();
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

    const list = await fetchRoomList();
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

    const list = await fetchRoomList();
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

describe('ready', () => {
  it('marks the player who said it, and nobody else', async () => {
    const room = await createRoom({ name: 'Готові' });
    const first = await connect();
    const second = await connect();
    first.join(room.roomId, 'player');
    await first.next('joined');
    second.join(room.roomId, 'player');
    await second.next('joined');

    first.socket.send(JSON.stringify({ t: 'ready', ready: true }));
    const view = await second.next('room', (message) =>
      message.room.seats.some((seat) => seat.ready),
    );

    expect(view.room.seats.filter((seat) => seat.ready)).toHaveLength(1);
    first.close();
    second.close();
  });

  it('is the player’s own to take back', async () => {
    const room = await createRoom({ name: 'Передумав' });
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'ready', ready: true }));
    await player.next('room', (message) => message.room.seats.some((seat) => seat.ready));
    player.socket.send(JSON.stringify({ t: 'ready', ready: false }));
    const view = await player.next('room', (message) =>
      message.room.seats.every((seat) => !seat.ready),
    );

    expect(view.room.seats.every((seat) => !seat.ready)).toBe(true);
    player.close();
  });
});

describe('the feed', () => {
  it('carries what people say to everyone in the room', async () => {
    const room = await createRoom({ name: 'Розмова' });
    const host = await connect();
    const player = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'chat', text: 'привіт' }));
    const view = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.text === 'привіт'),
    );

    expect(view.room.feed.at(-1)).toMatchObject({
      ...{ kind: 'chat', who: 'Оксана', text: 'привіт' },
      ...{ role: 'player', colors: { Оксана: 0 } },
    });
    host.close();
    player.close();
  });

  it('says who arrived and who was sent out', async () => {
    const room = await createRoom({ name: 'Події' });
    const host = await connect();
    const player = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    player.join(room.roomId, 'player');
    const seated = await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'kick', seat: seated.seat }));
    const view = await host.next('room', (message) =>
      message.room.feed.some((entry) => entry.event === 'kicked'),
    );

    expect(view.room.feed.map((entry) => entry.event)).toEqual(['joined', 'joined', 'kicked']);
    host.close();
    player.close();
  });

  it('refuses an empty line rather than putting it in the feed', async () => {
    const room = await createRoom({ name: 'Мовчання' });
    const player = await connect();
    player.join(room.roomId, 'player');
    const joined = await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'chat', text: '   ' }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(joined.room.feed.filter((entry) => entry.kind === 'chat')).toHaveLength(0);
    player.close();
  });
});

describe('leaving', () => {
  it('does not end the game, even when it is the host who walks out', async () => {
    const room = await createRoom({ name: 'Ведучий вийшов' });
    const host = await connect();
    const player = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    player.join(room.roomId, 'player');
    await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'leave' }));
    const view = await player.next('room', (message) => message.room.host === null);

    expect(view.room.phase).toBe('lobby');
    expect(view.room.seats).toHaveLength(1);
    const list = await fetchRoomList();
    expect(list.rooms.map((entry) => entry.roomId)).toContain(room.roomId);
    player.close();
    host.close();
  });

  it('frees the host slot for whoever takes it next', async () => {
    const room = await createRoom({ name: 'Новий ведучий' });
    const first = await connect();
    first.join(room.roomId, 'host');
    await first.next('joined');

    first.socket.send(JSON.stringify({ t: 'leave' }));
    const second = await connect();
    second.join(room.roomId, 'host');

    expect((await second.next('joined')).role).toBe('host');
    first.close();
    second.close();
  });
});

describe('ready and being away', () => {
  it('stops counting somebody as ready once their connection goes', async () => {
    const room = await createRoom({ name: 'Готовий і зник' });
    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    await watcher.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'ready', ready: true }));
    await watcher.next('room', (message) => message.room.seats.some((seat) => seat.ready));
    player.close();
    const view = await watcher.next('room', (message) =>
      message.room.seats.some((seat) => seat.away),
    );

    expect(view.room.seats.every((seat) => !seat.ready)).toBe(true);
    watcher.close();
  });
});
