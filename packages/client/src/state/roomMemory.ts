import type { CreatedRoom, Role } from '@svoyak/protocol';

/** What this browser knows about a room it has been in: enough to walk back in without
 *  asking anything again. */
export interface RoomMemory {
  roomId: string;
  name: string;
  pin: string;
  /** Present only for the browser that created the room. */
  hostKey?: string;
  /** Restores the same person, seat and score (D-28). */
  token?: string;
  role: Role;
  /** The password this browser got in with: asked once, not on every return (D-177). */
  password?: string;
  /** Set when this browser walked out on purpose, so going back does not walk in again.
   *  The room is still remembered, because Continue needs it. */
  left?: boolean;
  at: number;
}

export const LAST_GAME_KEY = 'svoyak.lastGame';
/** Every room this browser opened, by id. The last game is only ever one room, so a host
 *  who starts a second game must not lose the key to the first. */
export const HOST_KEYS_KEY = 'svoyak.hostKeys';
/** Every game this browser was in, newest first (D-166) — a private game whose link and PIN
 *  are lost is still one tap away. */
export const MY_GAMES_KEY = 'svoyak.myGames';
/** How many games the list keeps: a few weeks of game nights. */
const MY_GAMES_KEPT = 12;

function isMemory(value: unknown): value is RoomMemory {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as RoomMemory).roomId === 'string' &&
    (value as RoomMemory).roomId !== ''
  );
}

export function readMyGames(storage: Pick<Storage, 'getItem'>): RoomMemory[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(MY_GAMES_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isMemory) : [];
  } catch {
    return [];
  }
}

/** The list with `memory` put first, in place of what it held about the same room. */
export function myGamesWith(games: RoomMemory[], memory: RoomMemory): RoomMemory[] {
  return [memory, ...games.filter((game) => game.roomId !== memory.roomId)].slice(0, MY_GAMES_KEPT);
}

function writeMyGames(games: RoomMemory[]): void {
  try {
    window.localStorage.setItem(MY_GAMES_KEY, JSON.stringify(games));
  } catch {
    // The list is a convenience; the link and the PIN still work.
  }
}

/** A game the server no longer has, or that this browser was put out of, leaves the list. */
export function forgetMyGame(roomId: string): void {
  writeMyGames(readMyGames(window.localStorage).filter((game) => game.roomId !== roomId));
}

export function readHostKeys(storage: Pick<Storage, 'getItem'>): Record<string, string> {
  try {
    const raw = storage.getItem(HOST_KEYS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function hostKeyFor(roomId: string): string | null {
  if (typeof window === 'undefined') return null;
  return readHostKeys(window.localStorage)[roomId] ?? null;
}

function rememberHostKey(roomId: string, hostKey: string): void {
  try {
    const keys = readHostKeys(window.localStorage);
    keys[roomId] = hostKey;
    window.localStorage.setItem(HOST_KEYS_KEY, JSON.stringify(keys));
  } catch {
    // Without it the host can still close the game from inside the room.
  }
}

export function forgetHostKey(roomId: string): void {
  try {
    const keys = readHostKeys(window.localStorage);
    delete keys[roomId];
    window.localStorage.setItem(HOST_KEYS_KEY, JSON.stringify(keys));
  } catch {
    // Nothing to forget, then.
  }
}

export function readLastGame(storage: Pick<Storage, 'getItem'>): RoomMemory | null {
  try {
    const raw = storage.getItem(LAST_GAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomMemory;
    return typeof parsed?.roomId === 'string' && parsed.roomId !== '' ? parsed : null;
  } catch {
    return null;
  }
}

export function rememberGame(memory: RoomMemory): void {
  try {
    window.localStorage.setItem(LAST_GAME_KEY, JSON.stringify(memory));
  } catch {
    // Continue works without it; the room is still reachable by link or PIN.
  }
  writeMyGames(myGamesWith(readMyGames(window.localStorage), memory));
}

/** What this browser knows about one particular room, if anything: the last game, or any in
 *  its list. */
export function rememberedRoom(roomId: string): RoomMemory | null {
  const last = readLastGame(window.localStorage);
  if (last?.roomId === roomId) return last;
  return readMyGames(window.localStorage).find((game) => game.roomId === roomId) ?? null;
}

/** The room this browser can walk straight back into: one it holds a place in and did
 *  not deliberately leave. */
export function roomToRejoin(roomId: string): RoomMemory | null {
  const memory = rememberedRoom(roomId);
  return memory && memory.left !== true ? memory : null;
}

export function forgetLastGame(): void {
  try {
    window.localStorage.removeItem(LAST_GAME_KEY);
  } catch {
    // Nothing to forget, then.
  }
}

/** Called right after a room is created, before the socket join. */
export function rememberCreatedRoom(created: CreatedRoom, name: string): void {
  rememberHostKey(created.roomId, created.hostKey);
  rememberGame({
    roomId: created.roomId,
    name,
    pin: created.pin,
    hostKey: created.hostKey,
    role: 'host',
    at: Date.now(),
  });
}
