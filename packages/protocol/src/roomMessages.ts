import { z } from 'zod';
import { LiveRules, PIN_LENGTH, Role, type RoomView } from './rooms.ts';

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

/** The picker, or the host acting for them, opens a cell on the current round's board. */
export const PickQuestion = z.object({
  t: z.literal('pick'),
  themeIndex: z.number().int().min(0),
  questionIndex: z.number().int().min(0),
});

/** The picker, or the host acting for them, hands a `secret` question to another seat —
 *  `chooseAnswerer(pick)` (`docs/12-question-engine.md`). Starts the answer clock and
 *  puts that seat straight in the judged-answerer spot, the same one a won buzzer race
 *  reaches; there is no race for this kind. */
export const ChooseAnswerer = z.object({
  t: z.literal('choose_answerer'),
  seat: z.number().int(),
});

/** Whoever a `secret` question was handed to, or the host acting for them, names its price
 *  from the range the pack allows (D-58). Refused for anyone else, once already chosen, or
 *  for an amount the range does not allow. */
export const ChoosePrice = z.object({
  t: z.literal('choose_price'),
  amount: z.number().int().min(0),
});

/** Whoever is at the front of a `stake` auction's turn, or the host acting for them, bids
 *  — a raise or an all-in, never a free amount the server has to take on faith (D-52).
 *  Refused out of turn, or for an amount that is not a legal raise. */
export const PlaceBid = z.object({
  t: z.literal('bid'),
  amount: z.number().int().min(0),
});

/** Whoever is at the front of a `stake` auction's turn drops out. Refused out of turn, and
 *  on the picker's own opening turn — "the picker bids first" (D-52) is enforced, not a
 *  suggestion. */
export const PassBid = z.object({ t: z.literal('pass_bid') });

/** A player's own private stake for a `stakeAll` question — never on someone else's
 *  behalf (D-52), the same "always the sender's own seat" rule `buzz` already follows.
 *  Refused for a seat that has already staked, or for more than that seat actually has. */
export const SetStake = z.object({
  t: z.literal('set_stake'),
  amount: z.number().int().min(0),
});

/** The host's explicit "go" — buzzers open for the currently picked question. Nothing
 *  advances by itself (D-30); host-only, and a no-op once already armed. */
export const ArmBuzzers = z.object({ t: z.literal('arm_buzzers') });

/** A player's press. `at` is their own best guess at the server's clock when they pressed
 *  (D-07): the server clamps it, never trusts it outright. */
export const Buzz = z.object({
  t: z.literal('buzz'),
  at: z.number(),
});

/** The host's verdict on whoever the buzzer race gave the floor to. A right answer closes
 *  the question outright; a wrong one shuts that seat out and reopens the buzzers for
 *  whoever is left, unless nobody is left to try. */
export const JudgeAnswer = z.object({
  t: z.literal('judge'),
  correct: z.boolean(),
});

/** The seat the buzzer race gave the floor to taps straight off the pack's own lettered
 *  choices instead of answering aloud — always that seat's own pick, the same "never
 *  anyone else's seat" rule `buzz` already follows. Judged the instant it arrives, against
 *  the pack's own right answer: the same verdict `judge` reaches by the host's hand. */
export const SelectAnswer = z.object({
  t: z.literal('select_answer'),
  label: z.string().trim().min(1).max(8),
});

/** The host's verdict on one seat of a `forAll` question — every seated player answered at
 *  once, so there is no single floor to judge, one seat at a time instead. The question
 *  closes and reveals itself once every seat has one. */
export const JudgeSeat = z.object({
  t: z.literal('judge_seat'),
  seat: z.number().int(),
  correct: z.boolean(),
});

/** The host moves on from a decided question, revealed answer and all, back to the board.
 *  Nothing does this by itself (D-30) — refused while the question is still live. */
export const ContinueGame = z.object({ t: z.literal('continue') });

/** The host ends the question outright — nobody answered it, whether because the clock ran
 *  out, everyone who could try already has, or the host simply chooses to move on. Reveals
 *  the answer without crediting anyone; refused once the question is already decided. */
export const GiveUp = z.object({ t: z.literal('give_up') });

/** The host changes a rule that may change mid-game (`LiveRules`, D-57). Host only. */
export const SetLiveRules = z.object({
  t: z.literal('set_live_rules'),
  rules: LiveRules.partial(),
});

/** The host pauses the game, or lets it run again. A pause freezes the players only:
 *  their clocks stop and their moves are ignored until it ends. Host only. */
export const PauseGame = z.object({
  t: z.literal('pause'),
  paused: z.boolean(),
});

/** The host moves the board to another round, back or forth, the final included. Only
 *  from the board — refused while a question is open. Host only. */
export const JumpToRound = z.object({
  t: z.literal('jump_to_round'),
  roundIndex: z.number().int().min(0),
});

/** The host edits the current round's board: `played: true` takes a cell off it,
 *  `false` puts a played one back. Scores stay as they are. Only from the board. Host only. */
export const SetCell = z.object({
  t: z.literal('set_cell'),
  themeIndex: z.number().int().min(0),
  questionIndex: z.number().int().min(0),
  played: z.boolean(),
});

/** The host types a seat's score over, at any moment of the game. Host only. */
export const SetScore = z.object({
  t: z.literal('set_score'),
  seat: z.number().int(),
  score: z.number().int().min(-1_000_000_000).max(1_000_000_000),
});

/** The host moves whoever sits in seat `from` to seat `to`; whoever sat there, if
 *  anybody, moves the other way. Seats keep their scores. Host only. */
export const MoveSeat = z.object({
  t: z.literal('move_seat'),
  from: z.number().int(),
  to: z.number().int(),
});

/** Sent to a person the host just moved: this is the seat they sit in now. */
export const SeatChanged = z.object({
  t: z.literal('seat'),
  seat: z.number().int(),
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

export type PickQuestion = z.infer<typeof PickQuestion>;
export type ChooseAnswerer = z.infer<typeof ChooseAnswerer>;
export type ChoosePrice = z.infer<typeof ChoosePrice>;
export type SetLiveRules = z.infer<typeof SetLiveRules>;
export type PauseGame = z.infer<typeof PauseGame>;
export type JumpToRound = z.infer<typeof JumpToRound>;
export type SetCell = z.infer<typeof SetCell>;
export type SetScore = z.infer<typeof SetScore>;
export type MoveSeat = z.infer<typeof MoveSeat>;
export type SeatChanged = z.infer<typeof SeatChanged>;
export type PlaceBid = z.infer<typeof PlaceBid>;
export type PassBid = z.infer<typeof PassBid>;
export type SetStake = z.infer<typeof SetStake>;
export type ArmBuzzers = z.infer<typeof ArmBuzzers>;
export type Buzz = z.infer<typeof Buzz>;
export type JudgeAnswer = z.infer<typeof JudgeAnswer>;
export type SelectAnswer = z.infer<typeof SelectAnswer>;
export type JudgeSeat = z.infer<typeof JudgeSeat>;
export type ContinueGame = z.infer<typeof ContinueGame>;
export type GiveUp = z.infer<typeof GiveUp>;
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
