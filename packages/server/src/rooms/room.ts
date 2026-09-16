import { randomBytes, randomUUID } from 'node:crypto';
import type { CreateRoom, Role, RoomListing, RoomView, SeatView } from '@svoyak/protocol';
import { PIN_LENGTH } from '@svoyak/protocol';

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
  };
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
      };
    });
}

export function viewOf(room: RoomRecord): RoomView {
  const host = room.members.find((member) => member.role === 'host');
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
    watchers: room.members.filter((member) => member.role === 'watcher').length,
    phase: phaseOf(room),
    startedAt: room.startedAt,
  };
}

/** Which roles a newcomer could still take. The host slot is free the moment its holder
 *  leaves, exactly as in SIGame (D-43). */
export function freeRoles(room: RoomRecord): Role[] {
  const free: Role[] = ['watcher'];
  if (takenSeats(room).size < room.seats) free.unshift('player');
  if (!room.members.some((member) => member.role === 'host')) free.unshift('host');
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
    watchers: room.members.filter((member) => member.role === 'watcher').length,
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
