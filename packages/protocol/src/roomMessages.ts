import { z } from 'zod';
import type { FeedEntry } from './feed.ts';
import { PASSWORD_MAX, PIN_LENGTH, Role, type RoomView } from './rooms.ts';
import type { PatchOp } from './viewPatch.ts';

export * from './playMessages.ts';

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

/** The room changed: all of it but the feed, and of the feed only the lines new or changed
 *  since the last update (D-133) — the whole feed came with `joined`, and at a hundred lines
 *  it was most of every update's weight. `mergeFeed` brings a screen's copy up to date.
 *  Sent whole only when a screen has no view to patch, or asks for it (D-206). */
export const RoomChanged = z.object({
  t: z.literal('room'),
  /** This screen's count of views sent since it joined (`joined` is 0). */
  rev: z.number().int(),
  room: z.custom<Omit<RoomView, 'feed'>>(),
  feed: z.custom<FeedEntry[]>(),
});

/** The room changed, as only what differs from the view this screen was sent last (D-206):
 *  applied to the view of `base`, it is the view of `rev`. A screen whose view is not `base`
 *  asks for the whole room instead (`resync`). */
export const RoomPatched = z.object({
  t: z.literal('room_patch'),
  base: z.number().int(),
  rev: z.number().int(),
  ops: z.custom<PatchOp[]>(),
  feed: z.custom<FeedEntry[]>(),
});

/** A screen that missed a step of the room's patches asks for the whole room again. */
export const Resync = z.object({ t: z.literal('resync') });

export const JoinRefused = z.object({
  t: z.literal('join_refused'),
  /** `closed`: the server takes no newcomers for now (D-169). */
  reason: z.enum(['no_such_room', 'wrong_password', 'role_taken', 'room_full', 'closed']),
});

/** A client asks to come in; the server decides. */
export const JoinRoom = z.object({
  t: z.literal('join'),
  roomId: z.string(),
  role: Role,
  name: z.string().trim().min(1).max(30),
  pic: z.string().nullable(),
  password: z.string().max(PASSWORD_MAX).optional(),
  /** The code read out loud. Knowing it is a player's way in, and it never asks for the
   *  password (D-41). */
  pin: z.string().length(PIN_LENGTH).optional(),
  /** From a previous visit, to land back in the same seat. Never a way past the
   *  password: a room with one asks for it every time (D-41). */
  token: z.string().optional(),
});

export const LeaveRoom = z.object({ t: z.literal('leave') });

/** The join screen asks to hear when the list of games changes, and stops asking when it
 *  closes — instead of asking the list again every few seconds. */
export const WatchRooms = z.object({ t: z.literal('watch_rooms'), on: z.boolean() });

/** The list of games has changed: a screen watching it asks for it again, with its own
 *  search. Sent at most once a second. */
export const RoomsChanged = z.object({ t: z.literal('rooms_changed') });

/** Anyone in the room changes their own name or picture mid-game, from their profile. */
export const UpdateProfile = z.object({
  t: z.literal('profile'),
  name: JoinRoom.shape.name,
  pic: JoinRoom.shape.pic,
});

/** The host sends somebody out of the room. Not a ban: they may come back. */
export const KickSeat = z.object({
  t: z.literal('kick'),
  seat: z.number().int(),
});

export const Kicked = z.object({
  t: z.literal('kicked'),
  roomId: z.string(),
});

/** A player says they are ready, or takes it back. */
export const SetReady = z.object({
  t: z.literal('ready'),
  ready: z.boolean(),
});

/** Anyone in the room may talk, in any role. */
export const SendChat = z.object({
  t: z.literal('chat'),
  text: z.string().trim().min(1).max(300),
});

/** Closing the game from inside it: whoever holds the host role may (D-41). */
export const RemoveRoom = z.object({ t: z.literal('remove_room') });

export const RoomRemoved = z.object({
  t: z.literal('room_removed'),
  roomId: z.string(),
});

export type WatchRooms = z.infer<typeof WatchRooms>;
export type RoomsChanged = z.infer<typeof RoomsChanged>;
export type UpdateProfile = z.infer<typeof UpdateProfile>;
export type JoinRoom = z.infer<typeof JoinRoom>;
export type Joined = z.infer<typeof Joined>;
export type RoomChanged = z.infer<typeof RoomChanged>;
export type JoinRefused = z.infer<typeof JoinRefused>;
export type JoinRefusedReason = JoinRefused['reason'];
export type RoomRemoved = z.infer<typeof RoomRemoved>;
export type KickSeat = z.infer<typeof KickSeat>;
export type Kicked = z.infer<typeof Kicked>;
export type SetReady = z.infer<typeof SetReady>;
export type SendChat = z.infer<typeof SendChat>;
