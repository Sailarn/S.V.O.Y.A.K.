import type {
  AwardQuestion,
  ChangeScore,
  ClientMessage,
  LiveRules,
  PlaybackAction,
  PlaybackPart,
  SetAccess,
  VerdictOutcome,
} from '@svoyak/protocol';
import { connection } from '@/net/connection';

/** What only the host can ask of the room. Each is sent only from the host's own browser —
 *  the server refuses anyone else either way, but there is no point asking when the answer
 *  is already known. */
export interface HostCommands {
  start: () => void;
  /** Starts the game over, back in the lobby with the same pack, rules and seats. */
  restart: () => void;
  /** Judges every spot of an everyone-answers picture-point question at once (D-106). */
  judgePoints: () => void;
  /** Judges every number of an everyone-answers number question at once. */
  judgeNumbers: () => void;
  /** Puts the game's QR code, PIN and link on every screen, or takes it down (D-99). */
  showShare: (shown: boolean) => void;
  /** Sends whoever sits in that seat out of the room. Host only, and not a ban. */
  kick: (seat: number) => void;
  /** Takes the name a seat's player goes by now as the seat's own (D-28). */
  acceptName: (seat: number) => void;
  /** The host changes a rule that may change mid-game (D-57). */
  setLiveRules: (rules: Partial<LiveRules>) => void;
  /** The host changes the way in mid-game: password, listing, voice link (D-152). */
  setAccess: (access: Omit<SetAccess, 't'>) => void;
  /** The host ends an appeal's vote early, accepting it or turning it down (D-151). */
  settleAppeal: (accept: boolean) => void;
  /** The host lets a seat appeal, or takes the right away. */
  setAppealRight: (seat: number, allowed: boolean) => void;
  /** The host pauses the game for the players, or lets it run again. */
  setPaused: (paused: boolean) => void;
  /** The host moves the board to another round, back or forth. */
  jumpToRound: (roundIndex: number) => void;
  /** The host takes a cell off the board, or puts a played one back. */
  setCell: (themeIndex: number, questionIndex: number, played: boolean) => void;
  /** The host types a seat's score over, saying why if they want the feed to show it. */
  setScore: (seat: number, score: number, reason?: string) => void;
  /** Why the totals of these seats were typed over, said after the numbers. */
  explainScores: (seats: number[], reason: string) => void;
  /** The host moves whoever sits in one seat to another; whoever sat there moves back. */
  moveSeat: (from: number, to: number) => void;
  /** The host adds an empty seat at the end of the table. */
  addSeat: () => void;
  /** The host takes a seat away, with its score; whoever sat in it is sent out. */
  removeSeat: (seat: number) => void;
  /** The host's explicit "go" — opens the buzzers for the currently open question. */
  armBuzzers: () => void;
  /** The host's verdict on whoever the race gave the floor to; `close` ends the question on
   *  a wrong one, the answer shown, instead of reopening the buzzers. */
  judge: (outcome: VerdictOutcome, multiplier: number, close?: boolean) => void;
  /** The host's silent mark on one seat of an everyone-answers question (D-132). */
  judgeSeat: (seat: number, outcome: VerdictOutcome, multiplier: number) => void;
  /** Ends an everyone-answers question's writing before its clock (D-132). */
  endWriting: () => void;
  /** Stops waiting for a stake or a bid: one seat's, or everybody's still to come (D-236). */
  skipWaiting: (seat?: number) => void;
  /** Sums up an everyone-answers question, a seat without a mark wrong (D-132). */
  finishAnswers: () => void;
  /** Changes a verdict already given, by its line in the feed (D-87). */
  changeScore: (change: Omit<ChangeScore, 't'>) => void;
  /** Gives a question nobody scored on to a seat after all, by its line in the feed. */
  awardQuestion: (award: Omit<AwardQuestion, 't'>) => void;
  /** Moves on from a decided question, revealed answer and all, back to the board. */
  continueGame: () => void;
  /** The host ends the question outright, crediting nobody — the clock ran out, everyone
   *  eligible has tried, or the host simply chooses to move on. */
  giveUp: () => void;
  /** Settles a final turn shared by players tied on score (D-73). */
  chooseStriker: (seat: number) => void;
  /** Moves the show on to its next card sooner than it would by itself (D-74). */
  advanceShow: () => void;
  /** Settles who picks first when a round opens with the lowest score tied. */
  chooseFirst: (seat: number) => void;
  /** Moves on from a picked cell's theme and price to the question itself (D-77). */
  showQuestion: () => void;
  /** Gives the turn to pick to another seated player. */
  setPicker: (seat: number) => void;
  /** Moves the question's content on to its next step (D-80). */
  nextStep: () => void;
  /** Lets everyone go back to the open question's earlier steps (D-194). */
  openLookBack: () => void;
  /** Plays, pauses or seeks a part's shared clip for everyone (D-88). */
  controlMedia: (part: PlaybackPart, action: PlaybackAction, position: number) => void;
}

/** The host's commands, for the room store to carry. `isHost` is asked at the moment each
 *  command is sent, since a person's role can change while the store lives. */
export function hostCommands(isHost: () => boolean): HostCommands {
  const send = (message: ClientMessage) => {
    if (isHost()) connection.send(message);
  };

  return {
    start: () => send({ t: 'start' }),
    restart: () => send({ t: 'restart' }),
    judgePoints: () => send({ t: 'judge_points' }),
    judgeNumbers: () => send({ t: 'judge_numbers' }),
    showShare: (shown) => send({ t: 'show_share', shown }),
    kick: (seat) => send({ t: 'kick', seat }),
    acceptName: (seat) => send({ t: 'accept_name', seat }),
    setLiveRules: (rules) => send({ t: 'set_live_rules', rules }),
    setAccess: (access) => send({ t: 'set_access', ...access }),
    settleAppeal: (accept) => send({ t: 'settle_appeal', accept }),
    setAppealRight: (seat, allowed) => send({ t: 'set_appeal_right', seat, allowed }),
    setPaused: (paused) => send({ t: 'pause', paused }),
    jumpToRound: (roundIndex) => send({ t: 'jump_to_round', roundIndex }),
    setCell: (themeIndex, questionIndex, played) =>
      send({ t: 'set_cell', themeIndex, questionIndex, played }),
    setScore: (seat, score, reason) =>
      send({ t: 'set_score', seat, score, ...(reason?.trim() ? { reason: reason.trim() } : {}) }),
    explainScores: (seats, reason) => send({ t: 'explain_scores', seats, reason }),
    moveSeat: (from, to) => send({ t: 'move_seat', from, to }),
    addSeat: () => send({ t: 'add_seat' }),
    removeSeat: (seat) => send({ t: 'remove_seat', seat }),
    armBuzzers: () => send({ t: 'arm_buzzers' }),
    judge: (outcome, multiplier, close) =>
      send({ t: 'judge', outcome, multiplier, ...(close ? { close } : {}) }),
    judgeSeat: (seat, outcome, multiplier) => send({ t: 'judge_seat', seat, outcome, multiplier }),
    endWriting: () => send({ t: 'end_writing' }),
    skipWaiting: (seat) => send({ t: 'skip_waiting', ...(seat === undefined ? {} : { seat }) }),
    finishAnswers: () => send({ t: 'finish_answers' }),
    changeScore: (change) => send({ t: 'change_score', ...change }),
    awardQuestion: (award) => send({ t: 'award', ...award }),
    continueGame: () => send({ t: 'continue' }),
    giveUp: () => send({ t: 'give_up' }),
    chooseStriker: (seat) => send({ t: 'choose_striker', seat }),
    advanceShow: () => send({ t: 'advance_show' }),
    chooseFirst: (seat) => send({ t: 'choose_first', seat }),
    showQuestion: () => send({ t: 'show_question' }),
    setPicker: (seat) => send({ t: 'set_picker', seat }),
    nextStep: () => send({ t: 'next_step' }),
    openLookBack: () => send({ t: 'open_look_back' }),
    controlMedia: (part, action, position) => send({ t: 'control_media', part, action, position }),
  };
}
