import type { AppealKind, Role, RoomView, TappedSpot } from '@svoyak/protocol';
import { connection } from '@/net/connection';

/** Who this screen is in the room, as the moves below need to know. */
interface Me {
  role: Role | null;
  seat: number | null;
  room: RoomView | null;
}

/** The moves of a running game — picks, stakes, buzzes, answers, appeals. Each is sent
 *  only when this screen could make it: the server refuses anyone else either way, but
 *  there is no point asking when the answer is already known. */
export interface PlayCommands {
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
  pointAnswer: (spot: TappedSpot) => void;
  /** This seat's number on a number question. */
  numberAnswer: (text: string) => void;
  /** This player appeals a verdict on the question just shown (D-151). */
  appeal: (kind: AppealKind) => void;
  /** This player's vote on an appeal: was the disputed answer right? */
  voteAppeal: (right: boolean) => void;
}

export function playCommands(me: () => Me): PlayCommands {
  return {
    pick: (themeIndex, questionIndex) => {
      const { role, seat, room } = me();
      const isPicker = seat !== null && seat === room?.game?.pickerSeat;
      if (role === 'host' || isPicker) connection.send({ t: 'pick', themeIndex, questionIndex });
    },

    chooseAnswerer: (seatToChoose) => {
      const { role, seat, room } = me();
      const isPicker = seat !== null && seat === room?.game?.pickerSeat;
      if (role === 'host' || isPicker)
        connection.send({ t: 'choose_answerer', seat: seatToChoose });
    },

    choosePrice: (amount) => {
      const { role, seat, room } = me();
      const isAnswerer = seat !== null && seat === room?.game?.open?.race?.winnerSeat;
      if (role === 'host' || isAnswerer) connection.send({ t: 'choose_price', amount });
    },

    setStake: (amount) => {
      const { role, seat, room } = me();
      const isPending =
        seat !== null && room?.game?.open?.stakeAll?.pending.includes(seat) === true;
      if (role === 'player' && isPending) connection.send({ t: 'set_stake', amount });
    },

    placeBid: (amount) => {
      const { role, seat, room } = me();
      const isTurn = seat !== null && seat === room?.game?.open?.stake?.turn[0];
      if (role === 'host' || isTurn) connection.send({ t: 'bid', amount });
    },

    passBid: () => {
      const { role, seat, room } = me();
      const isTurn = seat !== null && seat === room?.game?.open?.stake?.turn[0];
      if (role === 'host' || isTurn) connection.send({ t: 'pass_bid' });
    },

    buzz: () => {
      if (me().role !== 'player') return;
      connection.send({ t: 'buzz', at: Date.now() + connection.getState().offsetMs });
    },

    passQuestion: () => {
      if (me().role === 'player') connection.send({ t: 'pass_question' });
    },

    appeal: (kind) => {
      if (me().role === 'player') connection.send({ t: 'appeal', kind });
    },

    voteAppeal: (right) => {
      if (me().role === 'player') connection.send({ t: 'vote_appeal', right });
    },

    strikeTheme: (themeIndex) => {
      const { role, seat, room } = me();
      const strikers = room?.game?.final?.strikers ?? [];
      const myTurn = seat !== null && strikers.length === 1 && strikers[0] === seat;
      if (role === 'host' || myTurn) connection.send({ t: 'strike_theme', themeIndex });
    },

    submitAnswer: (text) => {
      if (me().role === 'player') connection.send({ t: 'submit_answer', text });
    },

    pointAnswer: (spot) => {
      if (me().role === 'player') connection.send({ t: 'point_answer', ...spot });
    },

    numberAnswer: (text) => {
      if (me().role === 'player') connection.send({ t: 'number_answer', text });
    },

    selectAnswer: (label) => {
      const { role, seat, room } = me();
      const isWinner = seat !== null && seat === room?.game?.open?.race?.winnerSeat;
      if (role === 'player' && isWinner) connection.send({ t: 'select_answer', label });
    },
  };
}
