import type { JoinRefusedReason, LiveRules, Role, RoomView } from '@svoyak/protocol';
import { create } from 'zustand';
import { connection } from '@/net/connection';
import { useAccount } from '@/state/account';
import {
  forgetHostKey,
  forgetLastGame,
  hostKeyFor,
  readLastGame,
  rememberGame,
} from '@/state/roomMemory';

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
  /** Whoever a `secret` question was handed to, or the host acting for them, names its
   *  price from the range the pack allows (D-58). */
  choosePrice: (amount: number) => void;
  /** A player's own private stake for a `stakeAll` question — never on anyone's behalf. */
  setStake: (amount: number) => void;
  /** The host changes a rule that may change mid-game (D-57). */
  setLiveRules: (rules: Partial<LiveRules>) => void;
  /** The host pauses the game for the players, or lets it run again. */
  setPaused: (paused: boolean) => void;
  /** The host moves the board to another round, back or forth. */
  jumpToRound: (roundIndex: number) => void;
  /** The host takes a cell off the board, or puts a played one back. */
  setCell: (themeIndex: number, questionIndex: number, played: boolean) => void;
  /** The host types a seat's score over. */
  setScore: (seat: number, score: number) => void;
  /** The host moves whoever sits in one seat to another; whoever sat there moves back. */
  moveSeat: (from: number, to: number) => void;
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

  setLiveRules: (rules) => {
    if (get().role === 'host') connection.send({ t: 'set_live_rules', rules });
  },

  setPaused: (paused) => {
    if (get().role === 'host') connection.send({ t: 'pause', paused });
  },

  jumpToRound: (roundIndex) => {
    if (get().role === 'host') connection.send({ t: 'jump_to_round', roundIndex });
  },

  moveSeat: (from, to) => {
    if (get().role === 'host') connection.send({ t: 'move_seat', from, to });
  },

  setScore: (seat, score) => {
    if (get().role === 'host') connection.send({ t: 'set_score', seat, score });
  },

  setCell: (themeIndex, questionIndex, played) => {
    if (get().role === 'host')
      connection.send({ t: 'set_cell', themeIndex, questionIndex, played });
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
    const hostKey = hostKeyFor(message.room.roomId);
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
      ...(hostKey === null ? {} : { hostKey }),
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

  if (message.t === 'seat') {
    // The host moved this person: from now on they play from this seat.
    useRoom.setState({ seat: message.seat });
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
