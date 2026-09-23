import { randomBytes, randomUUID } from 'node:crypto';
import type {
  CreateRoom,
  FeedDetail,
  FeedEntry,
  FeedEvent,
  Role,
  RoomListing,
  RoomView,
  SeatView,
} from '@svoyak/protocol';
import { FEED_KEPT, PIN_LENGTH } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import { type GameRecord, gameViewOf, startGameRecord } from './game/record.ts';

/** One person's claim on a place in the room. The token is how they come back to the
 *  same seat from the same browser (D-28). */
export interface Member {
  token: string;
  role: Role;
  /** A player's seat; host and watchers have none. */
  seat: number | null;
  name: string;
  pic: string | null;
  connected: boolean;
  /** Said they are ready to play. Only players ever set it. */
  ready: boolean;
}

export interface RoomRecord {
  roomId: string;
  pin: string;
  name: string;
  /** Kept as given: this guards a friendly game, not a bank (D-43). */
  password: string;
  packId: string;
  packName: string;
  seats: number;
  rules: CreateRoom['rules'];
  /** Proves the browser that created the room is its host. */
  hostKey: string;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  members: Member[];
  /** Nickname bound to each seat when the game began (D-28). */
  bound: Record<number, string>;
  scores: Record<number, number>;
  /** Chat and events, oldest first, trimmed to the last hundred. */
  feed: FeedEntry[];
  /** Null until the host starts the game (D-30); one actor holding the board and whose
   *  turn it is, persisted with the rest of the room. */
  game: GameRecord | null;
}

export function newPin(): string {
  const max = 10 ** PIN_LENGTH;
  return String(randomBytes(4).readUInt32BE(0) % max).padStart(PIN_LENGTH, '0');
}

export function createRoom(request: CreateRoom, packName: string): RoomRecord {
  return {
    roomId: randomUUID(),
    pin: newPin(),
    name: request.name.trim(),
    password: request.password ?? '',
    packId: request.packId,
    packName,
    seats: request.players,
    rules: request.rules,
    hostKey: randomUUID(),
    createdAt: Date.now(),
    startedAt: null,
    endedAt: null,
    members: [],
    bound: {},
    scores: {},
    feed: [],
    game: null,
  };
}

/** Writes one line into the room's feed. The oldest lines fall off the end rather than
 *  a game growing a transcript nobody reads. */
export function note(
  room: RoomRecord,
  entry:
    | { kind: 'chat'; who: string; text: string }
    | { kind: 'event'; who: string; event: FeedEvent; detail?: FeedDetail },
): void {
  // A room read back from an older file has no feed at all.
  room.feed ??= [];

  // A flaky connection — or a server restart — can say "came back" five times in a row.
  // Coming and going is collapsed when it repeats; arriving and leaving are not, because
  // two people who share a name really are two arrivals.
  const last = room.feed.at(-1);
  if (
    entry.kind === 'event' &&
    (entry.event === 'back' || entry.event === 'away') &&
    last?.kind === 'event' &&
    last.who === entry.who &&
    last.event === entry.event
  ) {
    room.feed[room.feed.length - 1] = { ...last, at: Date.now() };
    return;
  }

  room.feed.push({ id: randomUUID(), at: Date.now(), ...entry });
  if (room.feed.length > FEED_KEPT) room.feed = room.feed.slice(-FEED_KEPT);
}

export function phaseOf(room: RoomRecord): RoomView['phase'] {
  if (room.endedAt !== null) return 'ended';
  return room.startedAt === null ? 'lobby' : 'playing';
}

function seatViews(room: RoomRecord): SeatView[] {
  return room.members
    .filter((member): member is Member & { seat: number } => member.seat !== null)
    .sort((left, right) => left.seat - right.seat)
    .map((member) => {
      const bound = room.bound[member.seat] ?? null;
      return {
        seat: member.seat,
        name: member.name,
        pic: member.pic,
        score: room.scores[member.seat] ?? 0,
        away: !member.connected,
        // Both names are shown when they differ, and the host decides what to do (D-28).
        boundName: bound !== null && bound !== member.name ? bound : null,
        ready: member.ready,
      };
    });
}

/** Somebody in this role who is actually connected. An away host is a host on record, not
 *  a host in the room: the chair is empty and anybody may sit in it (D-43). */
export function holderOf(room: RoomRecord, role: Role): Member | undefined {
  return room.members.find((member) => member.role === role && member.connected);
}

export function viewOf(room: RoomRecord): RoomView {
  const host = holderOf(room, 'host');
  return {
    roomId: room.roomId,
    name: room.name,
    pin: room.pin,
    packId: room.packId,
    packName: room.packName,
    rules: room.rules,
    seatCount: room.seats,
    seats: seatViews(room),
    host: host ? { name: host.name, pic: host.pic } : null,
    watchers: room.members.filter((member) => member.role === 'watcher' && member.connected).length,
    phase: phaseOf(room),
    startedAt: room.startedAt,
    feed: room.feed ?? [],
    game: room.game ? gameViewOf(room.game) : null,
  };
}

/** Which roles a newcomer could still take. The host slot is free the moment its holder
 *  leaves, exactly as in SIGame (D-43). */
export function freeRoles(room: RoomRecord): Role[] {
  const free: Role[] = ['watcher'];
  if (takenSeats(room).size < room.seats) free.unshift('player');
  if (!holderOf(room, 'host')) free.unshift('host');
  return free;
}

export function takenSeats(room: RoomRecord): Set<number> {
  return new Set(
    room.members.map((member) => member.seat).filter((seat): seat is number => seat !== null),
  );
}

/** Seats are given out, never chosen (D-28): the first free one. */
export function firstFreeSeat(room: RoomRecord): number | null {
  const taken = takenSeats(room);
  for (let seat = 1; seat <= room.seats; seat += 1) {
    if (!taken.has(seat)) return seat;
  }
  return null;
}

export function listingOf(room: RoomRecord): RoomListing {
  return {
    roomId: room.roomId,
    name: room.name,
    locked: room.password !== '',
    players: takenSeats(room).size,
    seats: room.seats,
    watchers: room.members.filter((member) => member.role === 'watcher' && member.connected).length,
    free: freeRoles(room),
    packName: room.packName,
    startedAt: room.startedAt,
  };
}

/** Binds every seated player's nickname to their seat, once, when play begins (D-28). */
export function startGame(room: RoomRecord): void {
  if (room.startedAt !== null) return;
  for (const member of room.members) {
    if (member.seat === null) continue;
    room.bound[member.seat] ??= member.name;
    room.scores[member.seat] ??= 0;
  }
  room.startedAt = Date.now();
}

/** Builds the board from the pack the moment play begins. Separate from `startGame`
 *  because reading a pack off disk is asynchronous and binding seats is not — the caller
 *  awaits the pack, then calls both. Idempotent, like `startGame`. */
export function beginPlay(room: RoomRecord, pack: Pack): void {
  if (room.game !== null) return;
  room.game = startGameRecord(pack, [...takenSeats(room)]);
}

/** Moves points for a seat. Scores live on the room, not the game (D-38) — the board only
 *  ever needs to know a cell's price, never who holds what. */
export function addScore(room: RoomRecord, seat: number, delta: number): void {
  room.scores[seat] = (room.scores[seat] ?? 0) + delta;
}

/** Who a seat is, by name: whoever sits in it now, or else the nickname bound to it when
 *  the game began. Null for a seat nobody has ever held. */
function seatName(room: RoomRecord, seat: number): string | null {
  const occupant = room.members.find((member) => member.seat === seat);
  return occupant?.name ?? room.bound[seat] ?? null;
}

/** The host types a seat's score over (D-63), at any moment, and the feed says so — from
 *  what, to what, and who changed it. Refuses a seat nobody has ever held, and a score that
 *  would not change. */
export function correctScore(
  room: RoomRecord,
  change: { seat: number; score: number },
  hostName: string,
): boolean {
  const subject = seatName(room, change.seat);
  const from = room.scores[change.seat] ?? 0;
  if (subject === null || from === change.score) return false;

  room.scores[change.seat] = change.score;
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'scoreChanged',
    detail: { kind: 'score', subject, from, to: change.score },
  });
  return true;
}

/** The host puts people back where they belong (D-64): whoever sits in seat `from` moves
 *  to seat `to`, and whoever sat there — if anybody — moves the other way. People move;
 *  seats never do: every score and every nickname bound at the start stays with its seat,
 *  and so does a seat's part in a question already under way. Hands back the tokens of
 *  everyone who moved, so each of them can be told their new seat. Refuses an empty seat
 *  to move from, a seat the room does not have, and moving a seat onto itself. */
export function moveSeat(
  room: RoomRecord,
  seats: { from: number; to: number },
  hostName: string,
): string[] | null {
  const { from, to } = seats;
  const inRange = (seat: number) => seat >= 1 && seat <= room.seats;
  if (from === to || !inRange(from) || !inRange(to)) return null;

  const moving = room.members.find((member) => member.seat === from);
  if (!moving) return null;
  const displaced = room.members.find((member) => member.seat === to);

  moving.seat = to;
  if (displaced) displaced.seat = from;
  note(room, {
    kind: 'event',
    who: hostName,
    event: 'seatsChanged',
    detail: { kind: 'seats', subject: moving.name, other: displaced?.name ?? null, from, to },
  });
  return displaced ? [moving.token, displaced.token] : [moving.token];
}

/** A verdict moves the answerer's score, and the feed records it with everything the
 *  table may want to check afterwards: the score before, the change, and which question it
 *  was (D-66). Recorded even when nothing moves — a no-risk miss is still a verdict. */
export function scoreVerdict(
  room: RoomRecord,
  verdict: { seat: number; correct: boolean; delta: number; theme: string; price: number },
): void {
  const before = room.scores[verdict.seat] ?? 0;
  const subject = seatName(room, verdict.seat) ?? '';
  if (verdict.delta !== 0) addScore(room, verdict.seat, verdict.delta);
  note(room, {
    kind: 'event',
    who: subject,
    event: 'verdict',
    detail: {
      kind: 'verdict',
      subject,
      outcome: verdict.correct ? 'right' : 'wrong',
      before,
      delta: verdict.delta,
      theme: verdict.theme,
      price: verdict.price,
    },
  });
}
