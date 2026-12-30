import { z } from 'zod';
import type { FeedEntry } from './feed.ts';
import type { GameView } from './game.ts';
import { GameRules } from './rules.ts';
import type { GameStats } from './stats.ts';

export * from './rules.ts';

export const ROOMS_PATH = '/api/rooms';

/** A round's media files, for every screen to load ahead of its questions. */
export function roundMediaPath(roomId: string, roundIndex: number): string {
  return `${ROOMS_PATH}/${roomId}/media/${roundIndex}`;
}

/** A round's files still to be shown, as entries inside the room's pack, in no order that
 *  says which question each is for. */
export interface RoundMedia {
  entries: string[];
}

/** Players join by a six-digit number read out loud; it needs no password (D-41). */
export const PIN_LENGTH = 6;

export const Role = z.enum(['host', 'player', 'watcher']);
export type Role = z.infer<typeof Role>;

/** A room's seats, fewest to most — at its start and as the host adds or removes them. */
export const MIN_SEATS = 2;
export const MAX_SEATS = 10;

export const PASSWORD_MAX = 60;

/** A link to the table's own voice chat (Discord, Meet, Telegram…), shown to everyone on the
 *  opening and round-end screens (D-152). Only `https:` — it is opened from every screen. */
export const VoiceLink = z
  .string()
  .trim()
  .max(300)
  .url()
  .refine((link) => link.startsWith('https://'));

export const CreateRoom = z.object({
  name: z.string().trim().min(1).max(60),
  password: z.string().max(PASSWORD_MAX).optional(),
  /** Whether the game is in the join screen's list. Off — the default — it is private:
   *  reachable by link or PIN only (D-152). */
  listed: z.boolean().optional(),
  voiceLink: VoiceLink.optional(),
  /** The code read out loud. Knowing it is a player's way in, and it never asks for the
   *  password (D-41). */
  pin: z.string().length(PIN_LENGTH).optional(),
  packId: z.string().regex(/^[0-9a-f]{64}$/),
  players: z.number().int().min(MIN_SEATS).max(MAX_SEATS),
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
  endedAt: number | null;
}

export interface RoomList {
  rooms: RoomListing[];
}

/** What a person in the room sees about everyone in it. */
export interface SeatView {
  seat: number;
  name: string;
  pic: string | null;
  /** The player's own colour, by its number (D-229); missing when nobody knows it any more. */
  color?: number;
  score: number;
  /** Away means the seat is theirs but they are not connected (D-28). */
  away: boolean;
  /** Connected, but with the game's app in the background (D-195): not in the game either. */
  hidden: boolean;
  /** The name bound to this seat when the game began, when it differs from the current
   *  one — the host reconciles it (D-28). */
  boundName: string | null;
  /** Said they are ready to play. The host can start without them; it is a signal, not
   *  a gate. */
  ready: boolean;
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
  /** The cards of seats whose players left during the game (D-233): only a picture of who was
   *  there. For the game those seats are empty, so nothing else counts them. */
  leftSeats: SeatView[];
  host: { name: string; pic: string | null } | null;
  watchers: number;
  /** `lobby` until the host starts; the engine takes over from there. */
  phase: 'lobby' | 'playing' | 'ended';
  startedAt: number | null;
  /** Chat and events in one list, oldest first. It travels with the room, so somebody
   *  who reconnects sees what they missed. */
  feed: FeedEntry[];
  /** Null until the host starts the game (D-30), present for the rest of the room's life
   *  — including after it ends, so the end screen can still show the final board. */
  game: GameView | null;
  /** Who did what, round by round (D-92) — empty until the first verdict. */
  stats: GameStats;
  /** The host has put the game's QR code, PIN and link on every screen (D-99). */
  shareShown: boolean;
  /** In the join screen's list, or private: by link or PIN only (D-152). */
  listed: boolean;
  /** Seats the host has taken the right to appeal from (D-151). */
  appealBarred: number[];
  voiceLink: string | null;
  /** The room's password — in the host's own view only, for the tools to show and change. */
  password?: string;
}
