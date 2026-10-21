import {
  type AppealKind,
  type JoinRefusedReason,
  mergeFeed,
  type PointSpot,
  type Role,
  type RoomView,
} from '@svoyak/protocol';
import { create } from 'zustand';
import { connection } from '@/net/connection';
import { useAccount } from '@/state/account';
import { type HostCommands, hostCommands } from '@/state/hostCommands';
import {
  forgetHostKey,
  forgetLastGame,
  forgetMyGame,
  hostKeyFor,
  readLastGame,
  rememberedRoom,
  rememberGame,
} from '@/state/roomMemory';
import {
  type PreloadReport,
  reportToRepeat,
  type SeatPreloads,
  seatPreloadAfter,
} from '@/state/seatPreload';

type Status = 'idle' | 'joining' | 'in' | 'refused';

/** What this screen last said about its preload, to say again after a dropped connection. */
let lastPreloadReport: PreloadReport | null = null;

/** The last thing this browser asked to join, so a dropped connection can ask again. */
let lastJoin: { roomId: string; role: Role; password?: string; pin?: string } | null = null;

interface RoomState extends HostCommands {
  status: Status;
  room: RoomView | null;
  role: Role | null;
  seat: number | null;
  refusedBecause: JoinRefusedReason | null;
  /** When a full room's away seat is freed, from the last refusal (D-107). */
  refusedFreesAt: number | null;
  /** The room that was just closed, so whoever is looking at it can be taken away. */
  removedRoomId: string | null;
  /** Set when the host sent this person out, so the screen can say so. */
  kickedFromRoomId: string | null;
  /** How far each seat has loaded the round's media (D-134). */
  preload: SeatPreloads | null;
  join: (request: { roomId: string; role: Role; password?: string; pin?: string }) => void;
  leave: () => void;
  /** Closes the game for everyone. Only the host is obeyed. */
  removeRoom: () => void;
  /** A player's own signal that they are ready to play. */
  setReady: (ready: boolean) => void;
  /** Says something to everyone in the room. */
  say: (text: string) => void;
  /** Tells the room this person's new name or picture, changed mid-game (D-143). */
  updateProfile: (profile: { name: string; pic: string | null }) => void;
  /** Tells the room how far this screen has loaded the round's media (D-134). */
  reportPreload: (progress: { roundIndex: number; percent: number; failed: number }) => void;
  /** Opens a cell on the board. Only sent when this browser is the picker or the host —
   *  the server refuses it either way, but there is no point asking when the answer is
   *  already known. */
  pick: (themeIndex: number, questionIndex: number) => void;
  /** The picker, or the host acting for them, hands a `secret` question to another seat —
   *  the same "only sent when it could work" gate as `pick`. */
  chooseAnswerer: (seat: number) => void;
  /** Whoever a `secret` question was handed to, or the host acting for them, names its
   *  price from the range the pack allows (D-58). */
  choosePrice: (amount: number) => void;
  /** A player's own private stake for a `stakeAll` question — never on anyone's behalf. */
  setStake: (amount: number) => void;
  /** Whoever a `stake` auction's turn belongs to, or the host acting for them, bids. */
  placeBid: (amount: number) => void;
  /** Whoever a `stake` auction's turn belongs to, or the host acting for them, drops out. */
  passBid: () => void;
  /** A player's press, timestamped against this browser's own guess at the server's
   *  clock (D-07) — the server clamps it, never trusts it outright. */
  buzz: () => void;
  /** A player passes on the open buzzer question: they do not know it (D-82). */
  passQuestion: () => void;
  /** This player's own typed answer (D-72) — while everyone writes, or instead of
   *  answering aloud when they hold the floor. */
  submitAnswer: (text: string) => void;
  /** A finalist strikes a theme on their own turn — or the host does, for them (D-73). */
  strikeTheme: (themeIndex: number) => void;
  /** The seat currently holding the floor taps one of the pack's own lettered choices,
   *  when the question offers them, instead of answering aloud — judged the instant it
   *  arrives, the same verdict `judge` would reach by the host's hand. */
  selectAnswer: (label: string) => void;
  /** This seat's spot on a picture-point question (D-106). */
  pointAnswer: (spot: PointSpot) => void;
  /** This player appeals a verdict on the question just shown (D-151). */
  appeal: (kind: AppealKind) => void;
  /** This player's vote on an appeal: was the disputed answer right? */
  voteAppeal: (right: boolean) => void;
}

/** The room a person is in right now. The server owns the truth; this is the projection
 *  of what it last said. */
export const useRoom = create<RoomState>((set, get) => ({
  ...hostCommands(() => get().role === 'host'),
  status: 'idle',
  room: null,
  role: null,
  seat: null,
  refusedBecause: null,
  refusedFreesAt: null,
  removedRoomId: null,
  kickedFromRoomId: null,
  preload: null,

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
    const forThisRoom = rememberedRoom(roomId);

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
    // Walking out flushes what let this browser in. Coming back means asking again, with
    // the password if the room has one.
    const memory = lastJoin === null ? null : rememberedRoom(lastJoin.roomId);
    lastJoin = null;
    if (memory) {
      const { token: _flushed, ...rest } = memory;
      rememberGame({ ...rest, left: true });
    }
    connection.send({ t: 'leave' });
    set({ status: 'idle', room: null, role: null, seat: null, refusedBecause: null });
  },

  removeRoom: () => {
    lastJoin = null;
    connection.send({ t: 'remove_room' });
  },

  setReady: (ready) => {
    if (get().role === 'player') connection.send({ t: 'ready', ready });
  },

  updateProfile: (profile) => {
    if (get().room) connection.send({ t: 'profile', ...profile });
  },

  say: (text) => {
    if (text.trim() !== '') connection.send({ t: 'chat', text: text.trim() });
  },

  reportPreload: (progress) => {
    const { status, room } = get();
    if (!room) return;
    lastPreloadReport = { roomId: room.roomId, ...progress };
    if (status === 'in') connection.send({ t: 'preload_progress', ...progress });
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

  choosePrice: (amount) => {
    const { role, seat, room } = get();
    const isAnswerer = seat !== null && seat === room?.game?.open?.race?.winnerSeat;
    if (role === 'host' || isAnswerer) connection.send({ t: 'choose_price', amount });
  },

  setStake: (amount) => {
    const { role, seat, room } = get();
    const isPending = seat !== null && room?.game?.open?.stakeAll?.pending.includes(seat) === true;
    if (role === 'player' && isPending) connection.send({ t: 'set_stake', amount });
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

  buzz: () => {
    if (get().role !== 'player') return;
    connection.send({ t: 'buzz', at: Date.now() + connection.getState().offsetMs });
  },

  passQuestion: () => {
    if (get().role === 'player') connection.send({ t: 'pass_question' });
  },

  appeal: (kind) => {
    if (get().role === 'player') connection.send({ t: 'appeal', kind });
  },

  voteAppeal: (right) => {
    if (get().role === 'player') connection.send({ t: 'vote_appeal', right });
  },

  strikeTheme: (themeIndex) => {
    const { role, seat, room } = get();
    const strikers = room?.game?.final?.strikers ?? [];
    const myTurn = seat !== null && strikers.length === 1 && strikers[0] === seat;
    if (role === 'host' || myTurn) connection.send({ t: 'strike_theme', themeIndex });
  },

  submitAnswer: (text) => {
    if (get().role === 'player') connection.send({ t: 'submit_answer', text });
  },

  pointAnswer: (spot) => {
    if (get().role === 'player') connection.send({ t: 'point_answer', ...spot });
  },

  selectAnswer: (label) => {
    const { role, seat, room } = get();
    const isWinner = seat !== null && seat === room?.game?.open?.race?.winnerSeat;
    if (role === 'player' && isWinner) connection.send({ t: 'select_answer', label });
  },
}));

/** Keeps the store in step with what the server says, and remembers the way back. */
connection.onMessage((message) => {
  if (message.t === 'joined') {
    const hostKey = hostKeyFor(message.room.roomId);
    useRoom.setState({
      status: 'in',
      role: message.role,
      seat: message.seat,
      room: message.room,
      refusedBecause: null,
      removedRoomId: null,
      kickedFromRoomId: null,
      preload: null,
    });
    rememberGame({
      roomId: message.room.roomId,
      name: message.room.name,
      pin: message.room.pin,
      role: message.role,
      token: message.token,
      left: false,
      ...(hostKey === null ? {} : { hostKey }),
      at: Date.now(),
    });
    const repeat = reportToRepeat(lastPreloadReport, {
      roomId: message.room.roomId,
      roundIndex: message.room.game?.roundIndex,
    });
    if (repeat) {
      const { roomId: _roomId, ...progress } = repeat;
      connection.send({ t: 'preload_progress', ...progress });
    }
  }

  if (message.t === 'seat_preload') {
    useRoom.setState((state) => ({ preload: seatPreloadAfter(state.preload, message) }));
  }

  if (message.t === 'room') {
    useRoom.setState((state) =>
      state.room?.roomId === message.room.roomId
        ? { room: { ...message.room, feed: mergeFeed(state.room.feed, message.feed) } }
        : state,
    );
  }

  if (message.t === 'room_removed') {
    forgetHostKey(message.roomId);
    forgetMyGame(message.roomId);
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
    if (lastJoin !== null) forgetMyGame(lastJoin.roomId);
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

  if (message.t === 'seat') {
    // The host moved this person: from now on they play from this seat.
    useRoom.setState({ seat: message.seat });
  }

  if (message.t === 'join_refused') {
    useRoom.setState({
      status: 'refused',
      refusedBecause: message.reason,
      refusedFreesAt: message.freesAt ?? null,
    });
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
