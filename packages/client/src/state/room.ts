import type {
  CreatedRoom,
  CreateRoom,
  JoinRefusedReason,
  Role,
  RoomListing,
  RoomView,
} from '@svoyak/protocol';
import { ROOMS_PATH } from '@svoyak/protocol';
import { create } from 'zustand';
import { connection } from '@/net/connection';
import { useAccount } from '@/state/account';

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
  /** Set when this browser walked out on purpose, so going back does not walk in again.
   *  The room is still remembered, because Continue needs it. */
  left?: boolean;
  at: number;
}

export const LAST_GAME_KEY = 'svoyak.lastGame';
/** Every room this browser opened, by id. The last game is only ever one room, so a host
 *  who starts a second game must not lose the key to the first. */
export const HOST_KEYS_KEY = 'svoyak.hostKeys';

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

function rememberGame(memory: RoomMemory): void {
  try {
    window.localStorage.setItem(LAST_GAME_KEY, JSON.stringify(memory));
  } catch {
    // Continue works without it; the room is still reachable by link or PIN.
  }
}

export async function createRoom(request: CreateRoom): Promise<CreatedRoom> {
  const response = await fetch(ROOMS_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? '');
  }
  return (await response.json()) as CreatedRoom;
}

export async function fetchRoom(roomId: string) {
  const response = await fetch(`${ROOMS_PATH}/${roomId}`);
  if (!response.ok) return null;
  return (await response.json()) as RoomListing;
}

/** Only the browser that opened the room can close it (D-41). */
export async function removeRoom(roomId: string, hostKey: string): Promise<boolean> {
  const response = await fetch(`${ROOMS_PATH}/${roomId}`, {
    method: 'DELETE',
    headers: { 'x-host-key': hostKey },
  });
  return response.ok;
}

/** What this browser knows about one particular room, if anything. */
export function rememberedRoom(roomId: string): RoomMemory | null {
  const memory = readLastGame(window.localStorage);
  return memory?.roomId === roomId ? memory : null;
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

export async function findRoomByPin(pin: string) {
  const response = await fetch(`${ROOMS_PATH}/by-pin/${pin}`);
  if (!response.ok) return null;
  return (await response.json()) as { roomId: string; name: string; locked: boolean };
}

type Status = 'idle' | 'joining' | 'in' | 'refused';

/** The last thing this browser asked to join, so a dropped connection can ask again. */
let lastJoin: { roomId: string; role: Role; password?: string; pin?: string } | null = null;

interface RoomState {
  status: Status;
  room: RoomView | null;
  role: Role | null;
  seat: number | null;
  refusedBecause: JoinRefusedReason | null;
  /** The room that was just closed, so whoever is looking at it can be taken away. */
  removedRoomId: string | null;
  /** Set when the host sent this person out, so the screen can say so. */
  kickedFromRoomId: string | null;
  join: (request: { roomId: string; role: Role; password?: string; pin?: string }) => void;
  leave: () => void;
  start: () => void;
  /** Closes the game for everyone. Only the host is obeyed. */
  removeRoom: () => void;
  /** Sends whoever sits in that seat out of the room. Host only, and not a ban. */
  kick: (seat: number) => void;
  /** A player's own signal that they are ready to play. */
  setReady: (ready: boolean) => void;
  /** Says something to everyone in the room. */
  say: (text: string) => void;
  /** Opens a cell on the board. Only sent when this browser is the picker or the host —
   *  the server refuses it either way, but there is no point asking when the answer is
   *  already known. */
  pick: (themeIndex: number, questionIndex: number) => void;
  /** The picker, or the host acting for them, hands a `secret` question to another seat —
   *  the same "only sent when it could work" gate as `pick`. */
  chooseAnswerer: (seat: number) => void;
  /** Whoever a `stake` auction's turn belongs to, or the host acting for them, bids. */
  placeBid: (amount: number) => void;
  /** Whoever a `stake` auction's turn belongs to, or the host acting for them, drops out. */
  passBid: () => void;
  /** The host's explicit "go" — opens the buzzers for the currently open question. */
  armBuzzers: () => void;
  /** A player's press, timestamped against this browser's own guess at the server's
   *  clock (D-07) — the server clamps it, never trusts it outright. */
  buzz: () => void;
  /** The host's verdict on whoever the race gave the floor to. */
  judge: (correct: boolean) => void;
  /** The seat currently holding the floor taps one of the pack's own lettered choices,
   *  when the question offers them, instead of answering aloud — judged the instant it
   *  arrives, the same verdict `judge` would reach by the host's hand. */
  selectAnswer: (label: string) => void;
  /** The host's verdict on one seat of a `forAll` question — every seated player answered
   *  at once, so there is no single floor to judge, one seat at a time instead. */
  judgeSeat: (seat: number, correct: boolean) => void;
  /** Moves on from a decided question, revealed answer and all, back to the board. */
  continueGame: () => void;
  /** The host ends the question outright, crediting nobody — the clock ran out, everyone
   *  eligible has tried, or the host simply chooses to move on. */
  giveUp: () => void;
}

/** The room a person is in right now. The server owns the truth; this is the projection
 *  of what it last said. */
export const useRoom = create<RoomState>((set, get) => ({
  status: 'idle',
  room: null,
  role: null,
  seat: null,
  refusedBecause: null,
  removedRoomId: null,
  kickedFromRoomId: null,

  join: ({ roomId, role, password, pin }) => {
    // Asking twice at once is how one person ended up in three seats: the second ask
    // arrives before the first answer, and the server has no way to tell them apart.
    const { status } = get();
    const sameRoom = lastJoin?.roomId === roomId && lastJoin?.role === role;
    if (sameRoom && (status === 'joining' || status === 'in')) return;

    lastJoin = {
      roomId,
      role,
      ...(password === undefined ? {} : { password }),
      ...(pin === undefined ? {} : { pin }),
    };
    set({ status: 'joining', refusedBecause: null });
    const remembered = readLastGame(window.localStorage);
    const forThisRoom = remembered?.roomId === roomId ? remembered : null;

    const account = useAccount.getState().account;
    connection.send({
      t: 'join',
      roomId,
      role,
      name: account?.name ?? '',
      pic: account?.pic ?? null,
      ...(password === undefined || password === '' ? {} : { password }),
      ...(pin === undefined ? {} : { pin }),
      ...(forThisRoom?.token === undefined ? {} : { token: forThisRoom.token }),
    });
  },

  leave: () => {
    lastJoin = null;
    // Walking out flushes what let this browser in. Coming back means asking again, with
    // the password if the room has one.
    const memory = readLastGame(window.localStorage);
    if (memory) {
      const { token: _flushed, ...rest } = memory;
      rememberGame({ ...rest, left: true });
    }
    connection.send({ t: 'leave' });
    set({ status: 'idle', room: null, role: null, seat: null, refusedBecause: null });
  },

  start: () => {
    if (get().role === 'host') connection.send({ t: 'start' });
  },

  removeRoom: () => {
    lastJoin = null;
    connection.send({ t: 'remove_room' });
  },

  kick: (seat) => {
    if (get().role === 'host') connection.send({ t: 'kick', seat });
  },

  setReady: (ready) => {
    if (get().role === 'player') connection.send({ t: 'ready', ready });
  },

  say: (text) => {
    if (text.trim() !== '') connection.send({ t: 'chat', text: text.trim() });
  },

  pick: (themeIndex, questionIndex) => {
    const { role, seat, room } = get();
    const isPicker = seat !== null && seat === room?.game?.pickerSeat;
    if (role === 'host' || isPicker) connection.send({ t: 'pick', themeIndex, questionIndex });
  },

  chooseAnswerer: (seatToChoose) => {
    const { role, seat, room } = get();
    const isPicker = seat !== null && seat === room?.game?.pickerSeat;
    if (role === 'host' || isPicker) connection.send({ t: 'choose_answerer', seat: seatToChoose });
  },

  placeBid: (amount) => {
    const { role, seat, room } = get();
    const isTurn = seat !== null && seat === room?.game?.open?.stake?.turn[0];
    if (role === 'host' || isTurn) connection.send({ t: 'bid', amount });
  },

  passBid: () => {
    const { role, seat, room } = get();
    const isTurn = seat !== null && seat === room?.game?.open?.stake?.turn[0];
    if (role === 'host' || isTurn) connection.send({ t: 'pass_bid' });
  },

  armBuzzers: () => {
    if (get().role === 'host') connection.send({ t: 'arm_buzzers' });
  },

  buzz: () => {
    if (get().role !== 'player') return;
    connection.send({ t: 'buzz', at: Date.now() + connection.getState().offsetMs });
  },

  judge: (correct) => {
    if (get().role === 'host') connection.send({ t: 'judge', correct });
  },

  selectAnswer: (label) => {
    const { role, seat, room } = get();
    const isWinner = seat !== null && seat === room?.game?.open?.race?.winnerSeat;
    if (role === 'player' && isWinner) connection.send({ t: 'select_answer', label });
  },

  judgeSeat: (seat, correct) => {
    if (get().role === 'host') connection.send({ t: 'judge_seat', seat, correct });
  },

  continueGame: () => {
    if (get().role === 'host') connection.send({ t: 'continue' });
  },

  giveUp: () => {
    if (get().role === 'host') connection.send({ t: 'give_up' });
  },
}));

/** Keeps the store in step with what the server says, and remembers the way back. */
connection.onMessage((message) => {
  if (message.t === 'joined') {
    useRoom.setState({
      status: 'in',
      role: message.role,
      seat: message.seat,
      room: message.room,
      refusedBecause: null,
      removedRoomId: null,
      kickedFromRoomId: null,
    });
    rememberGame({
      roomId: message.room.roomId,
      name: message.room.name,
      pin: message.room.pin,
      role: message.role,
      token: message.token,
      left: false,
      ...(hostKeyFor(message.room.roomId) === null
        ? {}
        : { hostKey: hostKeyFor(message.room.roomId) ?? '' }),
      at: Date.now(),
    });
  }

  if (message.t === 'room') {
    useRoom.setState((state) =>
      state.room?.roomId === message.room.roomId ? { room: message.room } : state,
    );
  }

  if (message.t === 'room_removed') {
    forgetHostKey(message.roomId);
    const memory = readLastGame(window.localStorage);
    if (memory?.roomId === message.roomId) forgetLastGame();
    useRoom.setState({
      status: 'idle',
      room: null,
      role: null,
      seat: null,
      removedRoomId: message.roomId,
    });
  }

  if (message.t === 'kicked') {
    lastJoinCleared();
    forgetLastGame();
    useRoom.setState({
      status: 'idle',
      room: null,
      role: null,
      seat: null,
      kickedFromRoomId: message.roomId,
    });
  }

  if (message.t === 'join_refused') {
    useRoom.setState({ status: 'refused', refusedBecause: message.reason });
  }
});

/** Being sent out means this browser stops trying to get back in. */
function lastJoinCleared(): void {
  lastJoin = null;
}

/** A connection that comes back asks to be let in again, with the token that restores the
 *  same seat (D-28). Nobody has to press anything. */
connection.subscribe((state) => {
  if (lastJoin === null) return;
  // A dropped socket means this browser is no longer in the room, whatever it thought.
  if (state.status === 'offline') {
    useRoom.setState({ status: 'idle' });
    return;
  }
  if (state.status === 'online' && useRoom.getState().status === 'idle') {
    useRoom.getState().join(lastJoin);
  }
});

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
