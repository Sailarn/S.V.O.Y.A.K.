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
} from '@svoyak/protocol';
import { PIN_LENGTH, trimFeed } from '@svoyak/protocol';
import { appealableIn } from './appeals.ts';
import { numberGuessesFor } from './game/numberPrivacy.ts';
import { privateTo, type Viewer } from './game/privacy.ts';
import type { GameRecord } from './game/record.ts';
import { colorsOf } from './playerColors.ts';
import { viewOf } from './roomView.ts';

/** One person's claim on a place in the room. The token is how they come back to the
 *  same seat from the same browser (D-28). */
export interface Member {
  token: string;
  /** Who this is, for the logs: random, made when they first join, kept through reconnects
   *  and renames, never the token — a log may be read by someone who must not be able to
   *  act as them. None on a place saved before there were ids (`playerIdOf`). */
  playerId?: string;
  role: Role;
  /** A player's seat; host and watchers have none. */
  seat: number | null;
  name: string;
  pic: string | null;
  connected: boolean;
  /** Said they are ready to play. Only players ever set it. */
  ready: boolean;
  /** A player's own colour in the chat (D-229): theirs for as long as they are in the room,
   *  through a rename and a change of seat. */
  color?: number;
  /** When they dropped, while they are away: the place is held for them only so long
   *  (D-107). */
  awaySince?: number;
  /** When their app went to the background, while it is there (D-195). */
  hiddenSince?: number;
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
  /** Chat and events, oldest first, trimmed to the last hundred of each. */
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
  /** The open question and the heading written for it (D-231); absent with none open. */
  questionNoted?: { key: string; entryId: string };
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

/** Writes one line into the room's feed and hands back its id. The oldest lines fall off the end rather than
 *  a game growing a transcript nobody reads. */
export function note(
  room: RoomRecord,
  entry:
    | { kind: 'chat'; who: string; text: string; role: Role; colors?: Record<string, number> }
    | { kind: 'event'; who: string; event: FeedEvent; detail?: FeedDetail; question?: string },
): string {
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
    return last.id;
  }

  const id = randomUUID();
  room.feed.push({ id, at: Date.now(), ...entry, ...colorsOf(room, entry) });
  room.feed = trimFeed(room.feed);
  return id;
}

export function phaseOf(room: RoomRecord): RoomView['phase'] {
  if (room.endedAt !== null) return 'ended';
  return room.startedAt === null ? 'lobby' : 'playing';
}

/** Somebody in this role who is actually connected. An away host is a host on record, not
 *  a host in the room: the chair is empty and anybody may sit in it (D-43). */
export function holderOf(room: RoomRecord, role: Role): Member | undefined {
  return room.members.find((member) => member.role === role && member.connected);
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
  const seen = numberGuessesFor(privateTo(open, viewer), {
    host: viewer.host,
    hints: room.rules.numberHint === true,
  });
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
  if (seatFor(room, '') !== null) free.unshift('player');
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

/** A seat somebody holds while nobody is connected to it. */
function isEmptySeat(member: Member): member is Member & { seat: number } {
  return member.seat !== null && !member.connected;
}

/** The seat a newcomer is given (D-176), and who held it while away, if anybody. A seat keeps
 *  its score and name for whoever sits in it, so an empty one — nobody connected — is
 *  anyone's: first one held under the newcomer's own name (most often they are the one who
 *  left), then a seat nobody holds, then the one empty longest. */
export function seatFor(
  room: RoomRecord,
  name: string,
): { seat: number; away: Member | null } | null {
  const empty = room.members
    .filter(isEmptySeat)
    .sort((one, other) => (one.awaySince ?? 0) - (other.awaySince ?? 0));
  const theirs = empty.find((member) => member.name === name);
  if (theirs) return { seat: theirs.seat, away: theirs };
  const free = firstFreeSeat(room);
  if (free !== null) return { seat: free, away: null };
  const longest = empty[0];
  return longest ? { seat: longest.seat, away: longest } : null;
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

/** Who a seat is, by name: whoever sits in it now, or else the nickname bound to it when
 *  the game began. Null for a seat nobody has ever held. */
export function seatName(room: RoomRecord, seat: number): string | null {
  const occupant = room.members.find((member) => member.seat === seat);
  return occupant?.name ?? room.bound[seat] ?? null;
}
