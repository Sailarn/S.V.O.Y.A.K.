import { randomBytes, randomUUID } from 'node:crypto';
import type {
  CreateRoom,
  FeedDetail,
  FeedEntry,
  FeedEvent,
  GameStats,
  Role,
  RoomListing,
  RoomView,
  SeatView,
} from '@svoyak/protocol';
import { FEED_KEPT, PIN_LENGTH } from '@svoyak/protocol';
import type { Pack } from '@svoyak/siq';
import { appealableIn } from './appeals.ts';
import { privateTo, type Viewer } from './game/privacy.ts';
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
  /** When they dropped, while they are away: the place is held for them only so long
   *  (D-107). */
  awaySince?: number;
}

export interface RoomRecord {
  roomId: string;
  pin: string;
  name: string;
  /** Kept as given: this guards a friendly game, not a bank (D-43). */
  password: string;
  /** In the join screen's list; private otherwise — by link or PIN only (D-152). */
  listed: boolean;
  voiceLink: string | null;
  /** Seats the host has taken the right to appeal from (D-151). */
  appealBarred?: number[];
  packId: string;
  packName: string;
  seats: number;
  rules: CreateRoom['rules'];
  /** Proves the browser that created the room is its host. */
  hostKey: string;
  createdAt: number;
  /** Since when nobody has been connected — the clock the room's expiry runs on (D-162).
   *  Absent while somebody is in the room. */
  vacantSince?: number;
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
  /** Who did what, round by round (D-92). */
  stats: GameStats;
  /** The host has put the QR code, PIN and link on every screen (D-99). */
  shareShown: boolean;
  /** The last question checked for a line saying nobody scored on it, so it gets one once. */
  unscoredNoted?: string;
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
    listed: request.listed ?? false,
    voiceLink: request.voiceLink ?? null,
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
    stats: {},
    shareShown: false,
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
    stats: room.stats ?? {},
    shareShown: room.shareShown ?? false,
    listed: room.listed,
    voiceLink: room.voiceLink,
    appealBarred: room.appealBarred ?? [],
  };
}

/** The room as one viewer may see it (D-71): the same for everybody, except what each seat
 *  holds privately in the open question, which only the host, that seat, and — once judged —
 *  the table get to see. */
export function viewFor(room: RoomRecord, viewer: Viewer): RoomView {
  const shared = viewOf(room);
  // The password is the host's to see and change, nobody else's (D-152).
  const view = viewer.host ? { ...shared, password: room.password } : shared;
  const open = view.game?.open;
  if (!view.game || !open) return view;
  const appealable = appealableIn(room);
  const seen = privateTo(open, viewer);
  // Only when somebody may: most questions never offer an appeal at all.
  const offered = appealable && appealable.mine.length + appealable.against.length > 0;
  return {
    ...view,
    game: { ...view.game, open: offered ? { ...seen, appealable } : seen },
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
    endedAt: room.endedAt,
  };
}

/** Binds every seated player's nickname to their seat, once, when play begins (D-28). */
/** «Готовий» means ready for what comes next — the start, or the next round (D-92) — so it
 *  is cleared once that has come. */
export function clearReady(room: RoomRecord): void {
  for (const member of room.members) member.ready = false;
}

export function startGame(room: RoomRecord): void {
  if (room.startedAt !== null) return;
  clearReady(room);
  for (const member of room.members) {
    if (member.seat === null) continue;
    room.bound[member.seat] ??= member.name;
    room.scores[member.seat] ??= 0;
  }
  room.startedAt = Date.now();
}

/** Undoes `startGame` and `beginPlay` (D-91): the room is back in its lobby, with the pack,
 *  the rules — mid-game changes included — and everyone in their seat as they are now.
 *  The seats' bound names, the scores and the board are gone. */
export function restartGame(room: RoomRecord): void {
  room.startedAt = null;
  room.endedAt = null;
  room.bound = {};
  room.scores = {};
  room.game = null;
  room.stats = {};
  delete room.unscoredNoted;
}

/** Builds the board from the pack the moment play begins. Separate from `startGame`
 *  because reading a pack off disk is asynchronous and binding seats is not — the caller
 *  awaits the pack, then calls both. Idempotent, like `startGame`. */
export function beginPlay(room: RoomRecord, pack: Pack): void {
  if (room.game !== null) return;
  room.game = startGameRecord(pack, [...takenSeats(room)], {
    turnTaking: room.rules.gameMode === 'turns',
  });
}

/** Who a seat is, by name: whoever sits in it now, or else the nickname bound to it when
 *  the game began. Null for a seat nobody has ever held. */
export function seatName(room: RoomRecord, seat: number): string | null {
  const occupant = room.members.find((member) => member.seat === seat);
  return occupant?.name ?? room.bound[seat] ?? null;
}
