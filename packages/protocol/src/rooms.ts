import { z } from 'zod';

export const ROOMS_PATH = '/api/rooms';

/** Players join by a six-digit number read out loud; it needs no password (D-41). */
export const PIN_LENGTH = 6;

export const Role = z.enum(['host', 'player', 'watcher']);
export type Role = z.infer<typeof Role>;

/** Only the rules the game needs today. SIGame's full set arrives with the engine. */
export const GameRules = z.object({
  answerSeconds: z.number().int().min(5).max(120),
  falseStart: z.boolean(),
  penalty: z.boolean(),
  automatic: z.boolean(),
});
export type GameRules = z.infer<typeof GameRules>;

export const CreateRoom = z.object({
  name: z.string().trim().min(1).max(60),
  password: z.string().max(60).optional(),
  /** The code read out loud. Knowing it is a player's way in, and it never asks for the
   *  password (D-41). */
  pin: z.string().length(PIN_LENGTH).optional(),
  packId: z.string().regex(/^[0-9a-f]{64}$/),
  players: z.number().int().min(2).max(10),
  rules: GameRules,
});
export type CreateRoom = z.infer<typeof CreateRoom>;

export interface CreatedRoom {
  roomId: string;
  pin: string;
  /** Proves this browser created the room. Kept by the client; never shown to anyone. */
  hostKey: string;
}

/** One line of the game list. Never says anything a person outside the room shouldn't
 *  know — no pack contents, no player names. */
export interface RoomListing {
  roomId: string;
  name: string;
  locked: boolean;
  /** Seats taken out of seats there are. */
  players: number;
  seats: number;
  watchers: number;
  /** Which roles a newcomer could still take. */
  free: Role[];
  packName: string;
  startedAt: number | null;
}

export interface RoomList {
  rooms: RoomListing[];
}

/** What a person in the room sees about everyone in it. */
export interface SeatView {
  seat: number;
  name: string;
  pic: string | null;
  score: number;
  /** Away means the seat is theirs but they are not connected (D-28). */
  away: boolean;
  /** The name bound to this seat when the game began, when it differs from the current
   *  one — the host reconciles it (D-28). */
  boundName: string | null;
}

export interface RoomView {
  roomId: string;
  name: string;
  pin: string;
  packId: string;
  packName: string;
  rules: GameRules;
  /** How many seats the room has; `seats` only holds the ones somebody sits in. */
  seatCount: number;
  seats: SeatView[];
  host: { name: string; pic: string | null } | null;
  watchers: number;
  /** `lobby` until the host starts; the engine takes over from there. */
  phase: 'lobby' | 'playing' | 'ended';
  startedAt: number | null;
}

/** Sent once a socket has been let into a room. */
export const Joined = z.object({
  t: z.literal('joined'),
  role: Role,
  /** The seat a player was given, or null for host and watchers. */
  seat: z.number().int().nullable(),
  /** Returning with this restores the same person, seat and score. */
  token: z.string(),
  room: z.custom<RoomView>(),
});

export const RoomChanged = z.object({
  t: z.literal('room'),
  room: z.custom<RoomView>(),
});

export const JoinRefused = z.object({
  t: z.literal('join_refused'),
  reason: z.enum(['no_such_room', 'wrong_password', 'role_taken', 'room_full', 'ended']),
});

/** A client asks to come in; the server decides. */
export const JoinRoom = z.object({
  t: z.literal('join'),
  roomId: z.string(),
  role: Role,
  name: z.string().trim().min(1).max(30),
  pic: z.string().nullable(),
  password: z.string().max(60).optional(),
  /** The code read out loud. Knowing it is a player's way in, and it never asks for the
   *  password (D-41). */
  pin: z.string().length(PIN_LENGTH).optional(),
  /** From a previous visit, to land back in the same seat. Never a way past the
   *  password: a room with one asks for it every time (D-41). */
  token: z.string().optional(),
});

export const LeaveRoom = z.object({ t: z.literal('leave') });

export const StartGame = z.object({ t: z.literal('start') });

/** The host sends somebody out of the room. Not a ban: they may come back. */
export const KickSeat = z.object({
  t: z.literal('kick'),
  seat: z.number().int(),
});

export const Kicked = z.object({
  t: z.literal('kicked'),
  roomId: z.string(),
});

/** Closing the game from inside it: whoever holds the host role may (D-41). */
export const RemoveRoom = z.object({ t: z.literal('remove_room') });

export const RoomRemoved = z.object({
  t: z.literal('room_removed'),
  roomId: z.string(),
});

export type JoinRoom = z.infer<typeof JoinRoom>;
export type Joined = z.infer<typeof Joined>;
export type RoomChanged = z.infer<typeof RoomChanged>;
export type JoinRefused = z.infer<typeof JoinRefused>;
export type JoinRefusedReason = JoinRefused['reason'];
export type RoomRemoved = z.infer<typeof RoomRemoved>;
export type KickSeat = z.infer<typeof KickSeat>;
export type Kicked = z.infer<typeof Kicked>;
