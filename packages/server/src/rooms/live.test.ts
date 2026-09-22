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
  type RoomView,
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
    rules: {
      thinkSeconds: 25,
      answerSeconds: 25,
      falseStart: true,
      penalty: true,
      automatic: false,
    },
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

/** A room with a host and two seated players, already playing — the starting point for
 *  everything that happens once a game is under way. */
async function playingRoom(overrides: Partial<CreateRoom> = {}) {
  const room = await createRoom({ name: 'Гра', players: 3, ...overrides });
  const host = await connect();
  host.join(room.roomId, 'host');
  await host.next('joined');
  const picker = await connect();
  picker.join(room.roomId, 'player');
  await picker.next('joined');
  const other = await connect();
  other.join(room.roomId, 'player');
  await other.next('joined');

  host.socket.send(JSON.stringify({ t: 'start' }));
  await picker.next('room', (message) => message.room.game !== null);

  return { room, host, picker, other };
}

/** `playingRoom`, with the picker's own first cell already open — where the buzzer race
 *  and everything after it starts from. */
async function openQuestion(overrides: Partial<CreateRoom> = {}) {
  const players = await playingRoom(overrides);
  players.picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
  await players.other.next(
    'room',
    (message) => message.room.game != null && message.room.game.open !== null,
  );
  return players;
}

/** `openQuestion`, armed and resolved in the other player's favour — deterministically, the
 *  same trick `the buzzer race` tests use: an exact `openedAt` claim always survives the
 *  clamp untouched, while a claim far in the future always collapses to "now". */
async function racedWonByOther(overrides: Partial<CreateRoom> = {}) {
  const players = await openQuestion(overrides);
  players.host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
  const armed = await players.picker.next(
    'room',
    (message) => message.room.game?.open != null && message.room.game.open.race !== null,
  );
  const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;

  players.other.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
  players.picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt + 10_000 }));
  await players.picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat != null);

  return players;
}

/** Plays one cell to a close, the shortest path: seat 1 answers correctly, however this
 *  particular kind reaches an answerer — a buzzer race for most kinds, a straight hand-off
 *  for `secret` (to seat 2, since seat 1 — this helper's own answerer — can never be the
 *  one it is handed to, so it answers instead and stays the picker), an auction for `stake`
 *  (seat 1 bids the opening minimum, seat 2 immediately passes), both seats judged correct
 *  at once for `forAll`. Used to walk a whole round (or the game) cell by cell in the tests
 *  below. Picks through the host rather than whichever seat currently holds `pickerSeat`,
 *  since a `secret` cell earlier in the same walk can hand that seat to someone else. */
async function playCellCorrectly(
  players: {
    host: Awaited<ReturnType<typeof connect>>;
    picker: Awaited<ReturnType<typeof connect>>;
    other: Awaited<ReturnType<typeof connect>>;
  },
  roundIndex: number,
  cell: { themeIndex: number; questionIndex: number },
): Promise<void> {
  const { host, picker, other } = players;
  // Round and cell together, never the cell alone: two rounds can share the same
  // (themeIndex, questionIndex) pair (the sample pack's final round does, against its own
  // first round), and `next()` rescans the whole inbox on every call — a predicate that
  // only names the cell can match an earlier round's own broadcast for that same cell
  // instead of waiting for this one.
  const isThisCell = (message: Extract<ServerMessage, { t: 'room' }>) =>
    message.room.game?.roundIndex === roundIndex &&
    message.room.game?.open?.themeIndex === cell.themeIndex &&
    message.room.game?.open?.questionIndex === cell.questionIndex;
  const closed = () =>
    picker.next(
      'room',
      (message) =>
        message.room.game?.open === null &&
        message.room.game.rounds[roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex]
          ?.played === true,
    );

  host.socket.send(JSON.stringify({ t: 'pick', ...cell }));
  const opened = await picker.next('room', isThisCell);
  const kind = opened.room.game?.open?.kind;

  // Every seated player answers at once — no race, no single winner to judge, and the
  // question reveals itself once both have a verdict.
  if (kind === 'forAll') {
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: true }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, correct: true }));
    await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.reveal != null,
    );
    host.socket.send(JSON.stringify({ t: 'continue' }));
    await closed();
    return;
  }

  // Both seats stake privately (never on the other's behalf), then the same per-seat
  // judging forAll uses takes over once staking is done.
  if (kind === 'stakeAll') {
    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 100 }));
    other.socket.send(JSON.stringify({ t: 'set_stake', amount: 100 }));
    await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.allAnswer != null,
    );
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: true }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, correct: true }));
    await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.reveal != null,
    );
    host.socket.send(JSON.stringify({ t: 'continue' }));
    await closed();
    return;
  }

  const answerer = kind === 'secret' ? 2 : 1;
  if (kind === 'secret') {
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
  } else if (kind === 'stake') {
    const boardPrice =
      opened.room.game?.rounds[roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex]
        ?.price ?? 0;
    host.socket.send(JSON.stringify({ t: 'bid', amount: boardPrice }));
    await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.stake?.highBid != null,
    );
    host.socket.send(JSON.stringify({ t: 'pass_bid' }));
  } else {
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
  }
  await picker.next(
    'room',
    (message) => isThisCell(message) && message.room.game?.open?.race?.winnerSeat === answerer,
  );

  host.socket.send(JSON.stringify({ t: 'judge', correct: true }));
  await picker.next(
    'room',
    (message) => isThisCell(message) && message.room.game?.open?.reveal != null,
  );

  host.socket.send(JSON.stringify({ t: 'continue' }));
  await closed();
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
        rules: {
          thinkSeconds: 25,
          answerSeconds: 25,
          falseStart: true,
          penalty: true,
          automatic: false,
        },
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

describe('the board once play begins', () => {
  it('is null until the host starts', async () => {
    const room = await createRoom({ name: 'Ще не почалось' });
    const player = await connect();
    player.join(room.roomId, 'player');

    expect((await player.next('joined')).room.game).toBeNull();
    player.close();
  });

  it('is built from the pack and broadcast to everyone, host included', async () => {
    const room = await createRoom({ name: 'Дошка' });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'start' }));
    const view = await player.next('room', (message) => message.room.game !== null);

    expect(view.room.game).toMatchObject({ roundIndex: 0, pickerSeat: 1 });
    expect(view.room.game?.rounds.map((round) => round.name)).toEqual(['1', 'FINAL']);
    expect(view.room.game?.rounds[0]?.themes.map((theme) => theme.name)).toEqual([
      'Cinema',
      'Music',
    ]);
    // Nothing is played until somebody actually picks a cell — a later engine step.
    expect(
      view.room.game?.rounds
        .flatMap((round) => round.themes)
        .flatMap((theme) => theme.questions)
        .every((question) => !question.played),
    ).toBe(true);
    host.close();
    player.close();
  });

  it('survives a restart: the same board comes back from disk', async () => {
    const room = await createRoom({ name: 'Перезапуск' });
    const host = await connect();
    host.join(room.roomId, 'host');
    await host.next('joined');
    const player = await connect();
    player.join(room.roomId, 'player');
    await player.next('joined');

    host.socket.send(JSON.stringify({ t: 'start' }));
    await host.next('room', (message) => message.room.game !== null);
    host.close();
    player.close();

    // Forgets everything held in memory, exactly like the process restarting — the next
    // lookup has to come off disk, the same way it would after a real crash.
    resetRooms();

    const watcher = await connect();
    watcher.join(room.roomId, 'watcher');
    const view = await watcher.next('joined');

    expect(view.room.game).toMatchObject({ roundIndex: 0, pickerSeat: 1 });
    watcher.close();
  });
});

describe('picking a question', () => {
  it('opens the cell the picker chooses, for the whole table, prompt and all', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.open).toEqual({
      themeIndex: 0,
      questionIndex: 1,
      kind: 'simple',
      prompt: [
        {
          kind: 'image',
          value: 'i (1).jpg',
          source: 'pack',
          placement: 'screen',
          waitForFinish: true,
        },
        {
          kind: 'audio',
          value: 'theme.mp3',
          source: 'pack',
          placement: 'background',
          waitForFinish: false,
        },
      ],
      shownAt: expect.any(Number),
      race: null,
      lockedOut: [],
      falseStarts: [],
      wrongLabels: [],
      thinkDeadline: null,
      pausedAt: null,
      answerDeadline: null,
      reveal: null,
    });
    host.close();
    picker.close();
    other.close();
  });

  it('lets the host open a cell for the picker too', async () => {
    const { host, picker, other } = await playingRoom();

    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 2 });
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a pick from anyone who is neither the picker nor the host', async () => {
    const { host, picker, other } = await playingRoom();

    // A refused pick leaves nothing to broadcast, so the only way to see it did nothing is
    // to check that the picker's own, later pick is the one that opens the board.
    other.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 3 }));
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 1 }));
    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );

    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 1 });
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a cell that is already open', async () => {
    const { host, picker, other } = await playingRoom();

    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
    await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );
    host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    const view = await other.next(
      'room',
      (message) => message.room.game != null && message.room.game.open !== null,
    );
    expect(view.room.game?.open).toMatchObject({ themeIndex: 0, questionIndex: 0 });
    host.close();
    picker.close();
    other.close();
  });
});

describe('a secret question', () => {
  it('hands the question to another seat, who is then judged normally', async () => {
    const { host, picker, other } = await playingRoom();
    // Cinema's third cell (price 300) is the sample pack's secret question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const chosen = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );
    expect(chosen.room.game?.open?.race?.winnerSeat).toBe(2);
    expect(chosen.room.game?.open?.answerDeadline).not.toBeNull();

    host.socket.send(JSON.stringify({ t: 'judge', correct: true }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(300);
    host.close();
    picker.close();
    other.close();
  });

  it('closes on a wrong answer instead of reopening for the rest of the table', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat != null);

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    // Only the chosen seat is ever locked out — seat 1 never got a turn to try.
    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[2]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses to hand the question to the picker themselves', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    picker.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 1 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));

    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );
    expect(view.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('lets the host choose the answerer on the picker behalf', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a choice from someone who is neither the picker nor the host', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 2 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'secret');

    other.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    // arm_buzzers is always refused for a secret question (chooseAnswerer is the only way
    // in) — a genuine no-op here, so a broadcast this predicate matches only ever means
    // the unauthorized choice above changed nothing.
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('a stake question', () => {
  it('runs the auction between the seated players, crediting the winning bid', async () => {
    const { host, picker, other } = await playingRoom();
    // Music's first cell (price 100) is the sample pack's stake question, minimum 100.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stake');

    picker.socket.send(JSON.stringify({ t: 'bid', amount: 100 }));
    await picker.next('room', (message) => message.room.game?.open?.stake?.highBid === 100);

    other.socket.send(JSON.stringify({ t: 'pass_bid' }));
    const resolved = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );
    expect(resolved.room.game?.open?.race?.winnerSeat).toBe(1);
    expect(resolved.room.game?.open?.stake?.turn).toEqual([1]);

    host.socket.send(JSON.stringify({ t: 'judge', correct: true }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(100);
    host.close();
    picker.close();
    other.close();
  });

  it("refuses to pass before the picker's own opening bid", async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stake');

    picker.socket.send(JSON.stringify({ t: 'pass_bid' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    // If the unauthorized pass had taken effect, the auction would already have a winner
    // (seat 2 left alone), and give_up would have nothing left to reveal.
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('always costs the bidder the price they won at on a wrong answer, whatever the penalty rule', async () => {
    const { host, picker, other } = await playingRoom({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: true,
        penalty: false,
        automatic: false,
      },
    });
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stake');
    picker.socket.send(JSON.stringify({ t: 'bid', amount: 100 }));
    await picker.next('room', (message) => message.room.game?.open?.stake?.highBid === 100);
    other.socket.send(JSON.stringify({ t: 'pass_bid' }));
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat != null);

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(-100);
    host.close();
    picker.close();
    other.close();
  });

  it('refuses a bid from a seat whose turn it is not', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stake');

    other.socket.send(JSON.stringify({ t: 'bid', amount: 100 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.stake?.highBid).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('a forAll question', () => {
  it('does not reveal until every seated player has a verdict', async () => {
    const { host, picker, other } = await playingRoom();
    // Cinema's fifth cell (price 500) is the sample pack's forAll question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: true }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.allAnswer?.pending.length ?? 2) < 2,
    );

    expect(view.room.game?.open?.allAnswer?.pending).toEqual([2]);
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('reveals and scores each seat once every seated player has a verdict', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: true }));
    await picker.next(
      'room',
      (message) => (message.room.game?.open?.allAnswer?.pending.length ?? 2) < 2,
    );
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, correct: false }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(500);
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-500);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[4]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('only the host may judge a seat', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 4 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'forAll');

    other.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    // If the unauthorized verdict had taken effect, seat 1 would already be out of
    // `pending`, but give_up reveals regardless — check the score stayed at zero instead.
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });
});

describe('a stakeAll question', () => {
  it('starts per-seat judging once both seats have staked, scoring each against its own stake', async () => {
    const { host, picker, other } = await playingRoom();
    // A seat can only stake up to its own current score, so give the picker one first —
    // Cinema's first cell (price 100), a plain question.
    await playCellCorrectly({ host, picker, other }, 0, { themeIndex: 0, questionIndex: 0 });
    // Music's second cell (price 200) is the sample pack's stakeAll question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');

    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 100 }));
    const oneStaked = await picker.next(
      'room',
      (message) => Object.keys(message.room.game?.open?.stakeAll?.stakes ?? {}).length === 1,
    );
    expect(oneStaked.room.game?.open?.allAnswer).toBeUndefined();

    other.socket.send(JSON.stringify({ t: 'set_stake', amount: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.allAnswer != null);

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: true }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, correct: false }));
    // "reveal != null" alone would also match the earlier Cinema cell's own reveal,
    // already sitting in the inbox from playCellCorrectly above — next() has no cursor.
    const view = await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.kind === 'stakeAll' && message.room.game.open.reveal != null,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(200);
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('always costs the seat its own stake on a wrong answer, whatever the penalty rule', async () => {
    const { host, picker, other } = await playingRoom({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: true,
        penalty: false,
        automatic: false,
      },
    });
    await playCellCorrectly({ host, picker, other }, 0, { themeIndex: 0, questionIndex: 0 });
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');
    picker.socket.send(JSON.stringify({ t: 'set_stake', amount: 100 }));
    other.socket.send(JSON.stringify({ t: 'set_stake', amount: 0 }));
    await picker.next('room', (message) => message.room.game?.open?.allAnswer != null);

    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, correct: false }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.allAnswer?.pending.length ?? 2) < 2,
    );

    // The picker had 100 from the earlier question; staking it all and losing leaves 0,
    // even though this room plays without the penalty rule.
    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('never lets the host stake on a player behalf', async () => {
    const { host, picker, other } = await playingRoom();
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 1 }));
    await picker.next('room', (message) => message.room.game?.open?.kind === 'stakeAll');

    host.socket.send(JSON.stringify({ t: 'set_stake', amount: 300 }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'give_up' }));

    // If the host's stake had taken effect, seat 1 would already be out of `pending`.
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    expect(view.room.game?.open?.stakeAll?.pending.slice().sort()).toEqual([1, 2]);
    host.close();
    picker.close();
    other.close();
  });
});

describe('the buzzer race', () => {
  it('broadcasts a real think deadline the instant the buzzers are armed', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );

    expect(armed.room.game?.open?.thinkDeadline).toEqual(expect.any(Number));
    expect(armed.room.game?.open?.thinkDeadline).toBeGreaterThan(Date.now());
    host.close();
    picker.close();
    other.close();
  });

  it('stays armed however long it takes a human to actually press', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    // Longer than the ~250ms collection window, with nobody having buzzed yet — arming
    // must not carry its own timeout, or a real player's reaction time alone would find
    // the race already reset to unarmed by the time they actually pressed.
    await new Promise((resolve) => setTimeout(resolve, 300));
    picker.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));

    const view = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(view.room.game?.open?.race?.winnerSeat).toBe(1);
    expect(view.room.game?.open?.lockedOut).toEqual([]);
    host.close();
    picker.close();
    other.close();
  });

  it('arms the buzzers only for the host', async () => {
    const { host, picker, other } = await openQuestion();

    // An unauthorized arm leaves nothing to broadcast, so the only way to see it did
    // nothing is that a buzz sent right after still lands as a false start — which could
    // only happen if the race was never actually opened.
    other.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));

    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.open?.race).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('resolves to whoever buzzed earliest, the same for everyone at the table', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;

    // The clamp bounds a claimed timestamp to [openedAt, whenever the server actually
    // received it] — so a claim of exactly `openedAt` always survives untouched, while one
    // far in the future always collapses to "now", which by the time it arrives is
    // necessarily later than `openedAt`. That makes the earlier of these two deterministic
    // regardless of real network or scheduling jitter between the two sends.
    other.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt + 10_000 }));

    const resolved = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(resolved.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('shuts a seat out with a false start, when the room plays with the penalty', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));

    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    host.close();
    picker.close();
    other.close();
  });

  it('does not lock anyone out when the room plays without the penalty', async () => {
    const { host, picker, other } = await openQuestion({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: false,
        penalty: true,
        automatic: false,
      },
    });

    other.socket.send(JSON.stringify({ t: 'buzz', at: Date.now() }));
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;

    other.socket.send(JSON.stringify({ t: 'buzz', at: openedAt + 10 }));
    const resolved = await picker.next(
      'room',
      (message) => message.room.game?.open?.race?.winnerSeat != null,
    );

    expect(resolved.room.game?.open?.lockedOut).toEqual([]);
    expect(resolved.room.game?.open?.race?.winnerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });
});

describe("the host's verdict", () => {
  it('only the host may judge', async () => {
    const { host, picker, other } = await racedWonByOther();

    other.socket.send(JSON.stringify({ t: 'judge', correct: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));

    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    // If the unauthorized "correct" verdict had taken effect, the question would already
    // be closed and revealed — a right verdict always closes it — and the host's own,
    // later wrong verdict would have nothing left to judge.
    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.open?.reveal).toBeNull();
    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-100);
    host.close();
    picker.close();
    other.close();
  });

  it('scores the winner and reveals the answer on a right verdict', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', correct: true }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(100);
    expect(view.room.game?.open?.reveal).toEqual({ right: ['Inception'], content: [] });
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('applies the penalty and reopens the buzzers on a wrong verdict, with others left to try', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(-100);
    expect(view.room.game?.open?.lockedOut).toEqual([2]);
    expect(view.room.game?.open?.race).toBeNull();
    expect(view.room.game?.open?.reveal).toBeNull();
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(false);
    host.close();
    picker.close();
    other.close();
  });

  it('does not penalize a wrong verdict when the room disables the rule', async () => {
    const { host, picker, other } = await racedWonByOther({
      rules: {
        thinkSeconds: 25,
        answerSeconds: 25,
        falseStart: true,
        penalty: false,
        automatic: false,
      },
    });

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });

  it('closes the question, revealed, once every seated player has tried and failed', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    await picker.next('room', (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0);

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) =>
        message.room.game?.open != null &&
        message.room.game.open.race !== null &&
        message.room.game.open.lockedOut.length > 0,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    // Seat 2 already won once, earlier in this same inbox — `winnerSeat != null` alone
    // would match that stale broadcast instead of waiting for this second race, which only
    // the picker (seat 1) can win now that seat 2 is locked out.
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.open?.lockedOut.slice().sort()).toEqual([1, 2]);
    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });
});

describe('a noRisk question', () => {
  it('never costs anything on a wrong verdict, even with the room penalty on', async () => {
    const { host, picker, other } = await playingRoom();
    // Cinema's fourth cell (price 400) is the sample pack's noRisk question.
    picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 3 }));
    await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.kind === 'noRisk' && message.room.game.open.race === null,
    );

    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.kind === 'noRisk' && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;

    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    await picker.next(
      'room',
      (message) =>
        message.room.game?.open?.kind === 'noRisk' && message.room.game.open.race?.winnerSeat === 1,
    );

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(0);
    host.close();
    picker.close();
    other.close();
  });
});

describe('selecting an answer', () => {
  /** `playingRoom`, with the picker having won the buzzer race on Music's third cell — the
   *  sample pack's lettered-options question: A Cello, B Flute, C Drum, right answer A. */
  async function racedOnOptionsQuestion(overrides: Partial<CreateRoom> = {}) {
    const players = await playingRoom(overrides);
    players.host.socket.send(JSON.stringify({ t: 'pick', themeIndex: 1, questionIndex: 2 }));
    await players.picker.next('room', (message) => message.room.game?.open?.options != null);

    players.host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await players.picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    players.picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    await players.picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);
    return players;
  }

  it('judges a right pick automatically, scoring and revealing', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion();

    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'A' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(300);
    expect(view.room.game?.open?.reveal).toEqual({ right: ['A'], content: [] });
    host.close();
    picker.close();
    other.close();
  });

  it('marks a wrong pick, penalizes it, and reopens the buzzers for whoever is left', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion();

    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'B' }));
    const view = await picker.next(
      'room',
      (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0,
    );

    expect(view.room.seats.find((seat) => seat.seat === 1)?.score).toBe(-300);
    expect(view.room.game?.open?.wrongLabels).toEqual(['B']);
    expect(view.room.game?.open?.race).toBeNull();
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('only the seat currently holding the floor may pick', async () => {
    const { host, picker, other } = await racedOnOptionsQuestion();

    other.socket.send(JSON.stringify({ t: 'select_answer', label: 'B' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    picker.socket.send(JSON.stringify({ t: 'select_answer', label: 'A' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    // If the unauthorized wrong pick had taken effect, seat 2 would already be locked out
    // and 'B' would already be marked — neither happened, only the picker's own right one.
    expect(view.room.game?.open?.lockedOut).toEqual([]);
    expect(view.room.game?.open?.wrongLabels).toEqual([]);
    expect(view.room.game?.open?.reveal).toEqual({ right: ['A'], content: [] });
    host.close();
    picker.close();
    other.close();
  });
});

describe('scores that move, and the next pick', () => {
  // `open === null` alone would match the room's very first broadcast, from before
  // anything was ever picked — every check here also needs something that is only true
  // once a real question has been judged and closed, to avoid matching that stale state.
  const backAtTheBoard = (message: { room: RoomView }) =>
    message.room.game?.open === null &&
    message.room.game.rounds[0]?.themes[0]?.questions[0]?.played === true;

  it('gives the winner the next turn once the host moves on', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', correct: true }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    host.socket.send(JSON.stringify({ t: 'continue' }));

    const view = await picker.next('room', backAtTheBoard);

    expect(view.room.game?.pickerSeat).toBe(2);
    host.close();
    picker.close();
    other.close();
  });

  it('leaves the previous picker in the turn when a question nobody took closes', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    await picker.next('room', (message) => (message.room.game?.open?.lockedOut.length ?? 0) > 0);
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const armed = await picker.next(
      'room',
      (message) =>
        message.room.game?.open != null &&
        message.room.game.open.race !== null &&
        message.room.game.open.lockedOut.length > 0,
    );
    const openedAt = armed.room.game?.open?.race?.openedAt ?? 0;
    picker.socket.send(JSON.stringify({ t: 'buzz', at: openedAt }));
    await picker.next('room', (message) => message.room.game?.open?.race?.winnerSeat === 1);
    host.socket.send(JSON.stringify({ t: 'judge', correct: false }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    host.socket.send(JSON.stringify({ t: 'continue' }));
    const view = await picker.next('room', backAtTheBoard);

    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('only the host may move the game on', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'judge', correct: true }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    other.socket.send(JSON.stringify({ t: 'continue' }));
    await new Promise((resolve) => setTimeout(resolve, 60));

    // Nothing broadcasts on a refusal, so the way to see it did nothing is that the
    // question is still open, reveal and all, exactly as the host's own verdict left it.
    await expect(picker.next('room', backAtTheBoard)).rejects.toThrow();
    host.close();
    picker.close();
    other.close();
  });

  it('refuses to move on while the question is still live', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'continue' }));
    // If `continue` had closed the question, arming its buzzers would find none to arm.
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );

    expect(view.room.game?.open).not.toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('giving up on a question', () => {
  it('reveals the answer without a winner, while waiting for a buzz', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.game?.rounds[0]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('reveals the answer with a winner still waiting to be judged, crediting nobody', async () => {
    const { host, picker, other } = await racedWonByOther();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    const view = await picker.next('room', (message) => message.room.game?.open?.reveal != null);

    expect(view.room.seats.find((seat) => seat.seat === 2)?.score).toBe(0);
    expect(view.room.game?.pickerSeat).toBe(1);
    host.close();
    picker.close();
    other.close();
  });

  it('only the host may give up on a question', async () => {
    const { host, picker, other } = await openQuestion();

    other.socket.send(JSON.stringify({ t: 'give_up' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));

    // If the unauthorized give-up had taken effect, the question would already be
    // revealed, and arming its buzzers afterwards would find nothing to arm.
    const view = await picker.next(
      'room',
      (message) => message.room.game?.open != null && message.room.game.open.race !== null,
    );
    expect(view.room.game?.open?.reveal).toBeNull();
    host.close();
    picker.close();
    other.close();
  });

  it('refuses once the question is already decided', async () => {
    const { host, picker, other } = await openQuestion();

    host.socket.send(JSON.stringify({ t: 'give_up' }));
    await picker.next('room', (message) => message.room.game?.open?.reveal != null);
    host.socket.send(JSON.stringify({ t: 'give_up' }));
    host.socket.send(JSON.stringify({ t: 'continue' }));

    const view = await picker.next(
      'room',
      (message) =>
        message.room.game?.open === null &&
        message.room.game.rounds[0]?.themes[0]?.questions[0]?.played === true,
    );
    expect(view.room.game?.open).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

// The sample pack's first round: five Cinema prices, then three Music ones.
const FIRST_ROUND_CELLS = [
  { themeIndex: 0, questionIndex: 0 },
  { themeIndex: 0, questionIndex: 1 },
  { themeIndex: 0, questionIndex: 2 },
  { themeIndex: 0, questionIndex: 3 },
  { themeIndex: 0, questionIndex: 4 },
  { themeIndex: 1, questionIndex: 0 },
  { themeIndex: 1, questionIndex: 1 },
  { themeIndex: 1, questionIndex: 2 },
];

describe('round end and the next round', () => {
  it('moves to the next round once every question in this one is played', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    const view = await picker.next('room', (message) => message.room.game?.roundIndex === 1);

    expect(view.room.game?.rounds[1]?.themes.map((theme) => theme.name)).toEqual(['History']);
    expect(view.room.game?.open).toBeNull();
    host.close();
    picker.close();
    other.close();
  });
});

describe('the game ending', () => {
  it('marks the room ended once the final round has nothing left to play', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    await picker.next('room', (message) => message.room.game?.roundIndex === 1);
    // The sample pack's final round: one theme, one question.
    await playCellCorrectly({ host, picker, other }, 1, { themeIndex: 0, questionIndex: 0 });

    const view = await picker.next('room', (message) => message.room.phase === 'ended');

    expect(view.room.game?.open).toBeNull();
    expect(view.room.game?.rounds[1]?.themes[0]?.questions[0]?.played).toBe(true);
    host.close();
    picker.close();
    other.close();
  });

  it('still shows the final board rather than dropping the game', async () => {
    const { host, picker, other } = await playingRoom();

    for (const cell of FIRST_ROUND_CELLS) {
      await playCellCorrectly({ host, picker, other }, 0, cell);
    }
    await picker.next('room', (message) => message.room.game?.roundIndex === 1);
    await playCellCorrectly({ host, picker, other }, 1, { themeIndex: 0, questionIndex: 0 });
    const view = await picker.next('room', (message) => message.room.phase === 'ended');

    const listing = await fetch(`${base}${ROOMS_PATH}/${view.room.roomId}`);
    expect(listing.status).toBe(200);
    host.close();
    picker.close();
    other.close();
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

    expect(view.room.feed.at(-1)).toMatchObject({ kind: 'chat', who: 'Оксана', text: 'привіт' });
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
    const list = await fetch(`${base}${ROOMS_PATH}`).then((r) => r.json() as Promise<RoomList>);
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

describe('coming back', () => {
  it('lets a locked phone back into its own seat without the password', async () => {
    const room = await createRoom({ name: 'Телефон заснув', password: 'secret' });
    const first = await connect();
    first.join(room.roomId, 'player', { password: 'secret' });
    const joined = await first.next('joined');
    first.close();

    // The tab was thrown away while the phone was locked, so the browser comes back with
    // nothing but what it wrote down: the room, the role and the token.
    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });
    const back = await again.next('joined');

    expect(back.seat).toBe(joined.seat);
    again.close();
  });

  it('still asks the password of somebody who gave their place up', async () => {
    const room = await createRoom({ name: 'Вийшов назовсім', password: 'secret' });
    const player = await connect();
    player.join(room.roomId, 'player', { password: 'secret' });
    const joined = await player.next('joined');

    player.socket.send(JSON.stringify({ t: 'leave' }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const again = await connect();
    again.join(room.roomId, 'player', { token: joined.token });

    expect((await again.next('join_refused')).reason).toBe('wrong_password');
    player.close();
    again.close();
  });

  it('asks the password of a token that wants a different role', async () => {
    const room = await createRoom({ name: 'Інша роль', password: 'secret' });
    const player = await connect();
    player.join(room.roomId, 'player', { password: 'secret' });
    const joined = await player.next('joined');

    const other = await connect();
    other.join(room.roomId, 'host', { token: joined.token });

    expect((await other.next('join_refused')).reason).toBe('wrong_password');
    player.close();
    other.close();
  });
});

describe('a host who dropped', () => {
  it('walks back into an empty chair with nothing but the token', async () => {
    const room = await createRoom({ name: 'Ведучий заснув', password: 'secret' });
    const first = await connect();
    first.join(room.roomId, 'host', { password: 'secret' });
    const joined = await first.next('joined');
    first.close();

    const again = await connect();
    again.join(room.roomId, 'host', { token: joined.token });

    expect((await again.next('joined')).role).toBe('host');
    again.close();
  });

  it('frees the chair while away, and is refused once somebody takes it', async () => {
    const room = await createRoom({ name: 'Чужий ведучий' });
    const first = await connect();
    first.join(room.roomId, 'host');
    const joined = await first.next('joined');
    first.close();
    await new Promise((resolve) => setTimeout(resolve, 30));

    const other = await connect();
    other.join(room.roomId, 'host');
    await other.next('joined');
    const again = await connect();
    again.join(room.roomId, 'host', { token: joined.token });

    expect((await again.next('join_refused')).reason).toBe('role_taken');
    other.close();
    again.close();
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
