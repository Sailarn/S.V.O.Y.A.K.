import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import {
  applyPatch,
  type CreatedRoom,
  type CreateRoom,
  DEFAULT_SOUND_MAP,
  type FeedEntry,
  mergeFeed,
  parseServerMessage,
  ROOMS_PATH,
  type Role,
  type RoomList,
  type RoomView,
  type ServerMessage,
} from '@svoyak/protocol';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { afterAll, beforeAll, expect } from 'vitest';
import { WebSocket } from 'ws';
import { importPack } from '../../packs/import.ts';
import { createSvoyakServer, type SvoyakServer } from '../../server.ts';
import { resetRooms } from '../store.ts';

const workspace = mkdtempSync(join(tmpdir(), 'svoyak-rooms-'));
let server: SvoyakServer;
/** The running server's own address, set once `useLiveServer` has started it. */
export let base: string;
/** The sample pack, imported once per test file. */
export let packId: string;

/** A pack's archive: its `content.xml` and any other files, by their path in it. */
function buildArchive(xml: string, files: Record<string, string> = {}): Buffer {
  const build = mkdtempSync(join(tmpdir(), 'svoyak-build-'));
  writeFileSync(join(build, 'content.xml'), xml);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(build, path)), { recursive: true });
    writeFileSync(join(build, path), text);
  }
  execFileSync('zip', ['-q', '-r', join(build, 'pack.siq'), 'content.xml', ...Object.keys(files)], {
    cwd: build,
  });
  return readFileSync(join(build, 'pack.siq'));
}

/** The rules a test room plays by unless it asks for others. */
export const TEST_RULES: CreateRoom['rules'] = {
  thinkSeconds: 25,
  answerSeconds: 25,
  falseStart: true,
  falseStartSeconds: 3,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
  finalForEveryone: false,
  autoPause: true,
  soundMap: DEFAULT_SOUND_MAP,
};

export async function createRoom(overrides: Partial<CreateRoom> = {}): Promise<CreatedRoom> {
  const body: CreateRoom = {
    name: 'Гра у четвер',
    packId,
    players: 2,
    // In the game list, so tests can read a room back from it; private is asked for.
    listed: true,
    rules: TEST_RULES,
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

export async function fetchRoomList(): Promise<RoomList> {
  const response = await fetch(`${base}${ROOMS_PATH}`);
  return (await response.json()) as RoomList;
}

/** A message as a test reads it: a room update with its feed already merged into the whole
 *  feed, the way a screen holds it — so a test asks `room.feed` what the table sees. */
export type Seen =
  | Exclude<ServerMessage, { t: 'room' } | { t: 'room_patch' }>
  | { t: 'room'; room: RoomView };

/** How long a test waits for a message before it fails. */
const WAIT_MS = 1_000;

/** Opens a socket, skips the welcome, and hands back a reader for what follows. */
export async function connect() {
  // Uncompressed: two test sockets' moves then reach the server in the order they are sent,
  // which the tests rely on and compression's own timing would shuffle.
  const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`, { perMessageDeflate: false });
  const inbox: Seen[] = [];
  // Every message exactly as it came, for a test about the wire itself.
  const wire: ServerMessage[] = [];
  let feed: FeedEntry[] = [];
  /** The room as this screen holds it, patches applied (D-206). */
  let view: unknown = null;
  /** Waits looking for something in the inbox, each asked again as a message comes in. */
  const waiting = new Set<() => void>();
  socket.on('message', (raw) => {
    const message = parseServerMessage(String(raw));
    if (message) wire.push(message);
    if (message?.t === 'joined') {
      feed = message.room.feed;
      view = message.room;
    }
    if (message?.t === 'room' || message?.t === 'room_patch') {
      feed = mergeFeed(feed, message.feed);
      view = message.t === 'room' ? message.room : applyPatch(view, message.ops);
      inbox.push({ t: 'room', room: { ...(view as RoomView), feed } });
    } else if (message) {
      inbox.push(message);
    }
    for (const lookAgain of waiting) lookAgain();
  });
  await new Promise((resolve) => socket.once('open', resolve));

  /** How far `next` has read, per kind of message: each call looks only at what arrived
   *  after the last message it handed back of that kind, so a second wait for the same shape
   *  can't match the first one's message, still sitting earlier in the inbox. */
  const readUpTo = new Map<Seen['t'], number>();

  /** Asks `look` now and again with every message that arrives, until it finds something —
   *  for up to a second. */
  const poll = <Found>(look: () => Found | undefined, failure: string): Promise<Found> =>
    new Promise((resolve, reject) => {
      const lookAgain = () => {
        const found = look();
        if (!found) return;
        stop();
        resolve(found);
      };
      const timer = setTimeout(() => {
        stop();
        reject(new Error(failure));
      }, WAIT_MS);
      const stop = () => {
        clearTimeout(timer);
        waiting.delete(lookAgain);
      };
      waiting.add(lookAgain);
      lookAgain();
    });

  /** Waits for a message of this kind, optionally for one that says something in
   *  particular — a room's state is broadcast more than once. Only messages after the last
   *  one this returned of the same kind count. */
  const next = <T extends Seen['t']>(
    type: T,
    matches: (message: Extract<Seen, { t: T }>) => boolean = () => true,
  ) =>
    poll(() => {
      const from = readUpTo.get(type) ?? 0;
      const index = inbox.findIndex(
        (message, position) =>
          position >= from && message.t === type && matches(message as Extract<Seen, { t: T }>),
      );
      const found = inbox[index] as Extract<Seen, { t: T }> | undefined;
      if (found) readUpTo.set(type, index + 1);
      return found;
    }, `no ${type} arrived`);

  /** Waits until the newest message of this kind matches — what the state is *now*, which
   *  an earlier `next` (often a helper's) may already have handed back: the last cell's close
   *  and the round's end arrive in one broadcast. `next` after it reads on from there. */
  const current = <T extends Seen['t']>(
    type: T,
    matches: (message: Extract<Seen, { t: T }>) => boolean = () => true,
  ) =>
    poll(() => {
      const index = inbox.findLastIndex((message) => message.t === type);
      const newest = inbox[index] as Extract<Seen, { t: T }> | undefined;
      if (!newest || !matches(newest)) return undefined;
      readUpTo.set(type, Math.max(readUpTo.get(type) ?? 0, index + 1));
      return newest;
    }, `the newest ${type} never matched`);

  const join = (roomId: string, role: Role, extra: Record<string, unknown> = {}) =>
    socket.send(JSON.stringify({ t: 'join', roomId, role, name: 'Оксана', pic: null, ...extra }));

  return { socket, next, current, join, wire, close: () => socket.close() };
}

/** The host presses «Далі» through a round's show and, on a tie for the lowest score, gives
 *  seat 1 the first pick. Every message after the show is over is ignored, so this is safe
 *  to send whether a show runs or not; the socket handles them in order, so whatever the
 *  host sends next finds the board. */
export function skipShow(host: Awaited<ReturnType<typeof connect>>): void {
  // The pack, every theme of the game, the round, its themes.
  for (let card = 0; card < 4; card += 1) {
    host.socket.send(JSON.stringify({ t: 'advance_show' }));
  }
  host.socket.send(JSON.stringify({ t: 'choose_first', seat: 1 }));
}

/** Once a round's results are up (D-92), the host moves on through the next round's show
 *  to its board. */
export async function nextRound(players: {
  host: Awaited<ReturnType<typeof connect>>;
  picker: Awaited<ReturnType<typeof connect>>;
}): Promise<void> {
  await players.picker.current('room', (message) => message.room.game?.show?.step === 'roundEnd');
  skipShow(players.host);
}

/** A room with a host and two seated players, already playing — the starting point for
 *  everything that happens once a game is under way. */
export async function playingRoom(overrides: Partial<CreateRoom> = {}) {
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
  await picker.next('room', (message) => message.room.game != null);
  skipShow(host);
  await picker.next(
    'room',
    (message) => message.room.game != null && message.room.game.show === null,
  );

  return { room, host, picker, other };
}

/** The host moves on from a just-picked cell's theme and price to the question (D-77), once
 *  the pick has landed — a pick reads the pack first, so a «Далі» sent straight behind it
 *  would arrive too early. Waits for the question itself to be up. */
export async function showPicked(
  host: Awaited<ReturnType<typeof connect>>,
  cell: { themeIndex: number; questionIndex: number },
): Promise<void> {
  const isThisCell = (message: Extract<Seen, { t: 'room' }>) =>
    message.room.game?.open?.themeIndex === cell.themeIndex &&
    message.room.game.open.questionIndex === cell.questionIndex;
  await host.next(
    'room',
    (message) => isThisCell(message) && message.room.game?.open?.announcing === true,
  );
  // Past the theme and price, and a special question's own card when it has one (D-84) — a
  // second press on a question already up is ignored.
  host.socket.send(JSON.stringify({ t: 'show_question' }));
  host.socket.send(JSON.stringify({ t: 'show_question' }));
  await host.next(
    'room',
    (message) => isThisCell(message) && message.room.game?.open?.announcing === false,
  );
  skipSteps(host);
}

/** The host presses «Далі» through the question's content until its last step is up (D-80)
 *  — ignored once there are none left. Messages are handled in order, so whatever the host
 *  sends next finds the last step. */
export function skipSteps(host: Awaited<ReturnType<typeof connect>>): void {
  for (let press = 0; press < 4; press += 1) host.socket.send(JSON.stringify({ t: 'next_step' }));
}

/** `playingRoom`, with the picker's own first cell already open — where the buzzer race
 *  and everything after it starts from. */
export async function openQuestion(overrides: Partial<CreateRoom> = {}) {
  const players = await playingRoom(overrides);
  players.picker.socket.send(JSON.stringify({ t: 'pick', themeIndex: 0, questionIndex: 0 }));
  await showPicked(players.host, { themeIndex: 0, questionIndex: 0 });
  return players;
}

/** `openQuestion`, armed and resolved in the other player's favour — deterministically, the
 *  same trick `the buzzer race` tests use: an exact `openedAt` claim always survives the
 *  clamp untouched, while a claim far in the future always collapses to "now". */
export async function racedWonByOther(overrides: Partial<CreateRoom> = {}) {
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

type Table = {
  host: Awaited<ReturnType<typeof connect>>;
  picker: Awaited<ReturnType<typeof connect>>;
  other: Awaited<ReturnType<typeof connect>>;
};

/** An everyone-answers question's writing, the shortest path (D-72): the host opens it, both
 *  players send an answer, and it waits until the host has both — writing is then over, and
 *  judging may start. `isThisQuestion` keeps the wait from matching an earlier question's
 *  broadcast still in the inbox. */
export async function everyoneWrites(
  { host, picker, other }: Table,
  isThisQuestion: (message: Extract<Seen, { t: 'room' }>) => boolean = () => true,
): Promise<void> {
  skipSteps(host);
  host.socket.send(JSON.stringify({ t: 'arm_buzzers' }));
  await picker.next(
    'room',
    (message) => isThisQuestion(message) && message.room.game?.open?.answerDeadline != null,
  );
  picker.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Відповідь' }));
  other.socket.send(JSON.stringify({ t: 'submit_answer', text: 'Відповідь' }));
  await host.next(
    'room',
    (message) =>
      isThisQuestion(message) && Object.keys(message.room.game?.open?.answers ?? {}).length === 2,
  );
}

/** Plays one cell to a close, the shortest path: seat 1 answers correctly, however this
 *  particular kind reaches an answerer — a buzzer race for most kinds, a straight hand-off
 *  for `secret` (to seat 2, since seat 1 — this helper's own answerer — can never be the
 *  one it is handed to, so it answers instead and stays the picker), an auction for `stake`
 *  (the picker bids the opening minimum, the other seat immediately passes), the picker's own
 *  answer for `noRisk` (D-81), both seats judged correct
 *  at once for `forAll`. Used to walk a whole round (or the game) cell by cell in the tests
 *  below. Picks through the host rather than whichever seat currently holds `pickerSeat`,
 *  since a `secret` cell earlier in the same walk can hand that seat to someone else. */
export async function playCellCorrectly(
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
  // (themeIndex, questionIndex) pair — the sample pack's final round does, against its own
  // first round.
  const isThisCell = (message: Extract<Seen, { t: 'room' }>) =>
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

  skipShow(host);
  host.socket.send(JSON.stringify({ t: 'pick', ...cell }));
  const opened = await picker.next('room', isThisCell);
  host.socket.send(JSON.stringify({ t: 'show_question' }));
  host.socket.send(JSON.stringify({ t: 'show_question' }));
  skipSteps(host);
  const kind = opened.room.game?.open?.kind;

  // Every seated player answers at once — no race, no single winner to judge, and the
  // question reveals itself once both have a verdict.
  if (kind === 'forAll') {
    await everyoneWrites(players, isThisCell);
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, outcome: 'right' }));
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
    await everyoneWrites(players, isThisCell);
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 1, outcome: 'right' }));
    host.socket.send(JSON.stringify({ t: 'judge_seat', seat: 2, outcome: 'right' }));
    await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.reveal != null,
    );
    host.socket.send(JSON.stringify({ t: 'continue' }));
    await closed();
    return;
  }

  // A no-risk question is the picker's own (D-81), and the auction below is won by whoever
  // bids first — the picker too — so both go to whoever holds the turn.
  const picking = opened.room.game?.pickerSeat ?? 1;
  const answerer = kind === 'secret' ? 2 : kind === 'noRisk' || kind === 'stake' ? picking : 1;
  if (kind === 'secret') {
    host.socket.send(JSON.stringify({ t: 'choose_answerer', seat: 2 }));
    const handed = await picker.next(
      'room',
      (message) => isThisCell(message) && message.room.game?.open?.race?.winnerSeat === 2,
    );
    const price = handed.room.game?.open?.secretPrice;
    if (price?.chosen === null) {
      host.socket.send(JSON.stringify({ t: 'choose_price', amount: price.maximum }));
    }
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
  } else if (kind !== 'noRisk') {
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

  host.socket.send(JSON.stringify({ t: 'judge', outcome: 'right' }));
  await picker.next(
    'room',
    (message) => isThisCell(message) && message.room.game?.open?.reveal != null,
  );

  host.socket.send(JSON.stringify({ t: 'continue' }));
  await closed();
}

/** Imports a pack of a test's own, written out as `content.xml`, and hands back its id —
 *  for what the sample pack does not carry. Call once the server is up. */
export async function importXmlPack(
  xml: string,
  files: Record<string, string> = {},
): Promise<string> {
  const imported = await importPack('extra.siq', Readable.from(buildArchive(xml, files)));
  return imported.packId;
}

/** Every live test file plays against its own server, with its own data directory and its
 *  own copy of the sample pack. Called once, at the top of the file. */
export function useLiveServer(): void {
  beforeAll(async () => {
    process.env.SVOYAK_DATA_DIR = workspace;
    // A drop pauses at once here, as it would with no grace; the grace has tests of its own.
    process.env.SVOYAK_AWAY_GRACE_SECONDS = '0';
    resetRooms();
    ({ packId } = await importPack('sample.siq', Readable.from(buildArchive(SAMPLE_PACK_XML))));

    server = createSvoyakServer();
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await server.close();
    rmSync(workspace, { recursive: true, force: true });
  });
}

/** Every cell of the sample pack's first round, in board order. */
export const FIRST_ROUND_CELLS = [
  { themeIndex: 0, questionIndex: 0 },
  { themeIndex: 0, questionIndex: 1 },
  { themeIndex: 0, questionIndex: 2 },
  { themeIndex: 0, questionIndex: 3 },
  { themeIndex: 0, questionIndex: 4 },
  { themeIndex: 1, questionIndex: 0 },
  { themeIndex: 1, questionIndex: 1 },
  { themeIndex: 1, questionIndex: 2 },
];
