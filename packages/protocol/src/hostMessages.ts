import { z } from 'zod';
import { PLAYBACK_ACTIONS, PLAYBACK_PARTS } from './game.ts';
import { PASSWORD_MAX, VoiceLink } from './rooms.ts';
import { LiveRules } from './rules.ts';

// What the host's tools send (D-60…D-64), and what the server answers a moved person with.
// Every one of them is refused for anyone who does not hold the host role.

/** The host changes a rule that may change mid-game (`LiveRules`, D-57). Host only. */
export const SetLiveRules = z.object({
  t: z.literal('set_live_rules'),
  rules: LiveRules.partial(),
});

/** The host changes the way into the room mid-game (D-152): the password (empty removes
 *  it), whether the game is listed, the voice chat link (null removes it). Host only. */
export const SetAccess = z.object({
  t: z.literal('set_access'),
  password: z.string().max(PASSWORD_MAX).optional(),
  listed: z.boolean().optional(),
  voiceLink: VoiceLink.nullable().optional(),
});

/** The host pauses the game, or lets it run again. A pause freezes the players only:
 *  their clocks stop and their moves are ignored until it ends. Host only. */
export const PauseGame = z.object({
  t: z.literal('pause'),
  paused: z.boolean(),
});

/** The host starts the game over (D-91): back to the lobby with the same pack, rules and
 *  seats, as before «Почати гру» was pressed. Scores and the board go; the chat stays.
 *  Host only. */
export const RestartGame = z.object({ t: z.literal('restart') });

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

/** The longest reason a score change may give. */
export const SCORE_REASON_MAX = 120;

/** The host types a seat's score over, at any moment of the game. Host only. */
export const SetScore = z.object({
  t: z.literal('set_score'),
  seat: z.number().int(),
  score: z.number().int().min(-1_000_000_000).max(1_000_000_000),
  /** Why, in the host's words — shown in the feed with the change (handoff: score correction
   *  "only gains a reason, which is what the feed shows"). */
  reason: z.string().trim().max(SCORE_REASON_MAX).optional(),
});

/** Why the totals typed over were changed, when the host says it after the numbers: for the
 *  latest line of each of the seats that gives no reason yet. */
export const ExplainScores = z.object({
  t: z.literal('explain_scores'),
  seats: z.array(z.number().int()).min(1),
  reason: z.string().trim().min(1).max(SCORE_REASON_MAX),
});

/** The host moves whoever sits in seat `from` to seat `to`; whoever sat there, if
 *  anybody, moves the other way. Seats keep their scores. Host only. */
export const MoveSeat = z.object({
  t: z.literal('move_seat'),
  from: z.number().int(),
  to: z.number().int(),
});

/** The host takes a seat's new name as its own (D-28): the name it began the game with is no
 *  longer shown beside it. Host only. */
export const AcceptName = z.object({
  t: z.literal('accept_name'),
  seat: z.number().int(),
});

/** The host adds an empty seat at the end of the table, as in SIGame. Host only. */
export const AddSeat = z.object({
  t: z.literal('add_seat'),
});

/** The host takes a seat away, as in SIGame: its score and statistics go with it, whoever
 *  sat in it is sent out, and the seats after it move down by one. Only from the board,
 *  before the final. Host only. */
export const RemoveSeat = z.object({
  t: z.literal('remove_seat'),
  seat: z.number().int(),
});

/** Sent to a person the host just moved: this is the seat they sit in now. */
export const SeatChanged = z.object({
  t: z.literal('seat'),
  seat: z.number().int(),
});

/** The host settles a final turn shared by players tied on score: this seat strikes now. */
export const ChooseStriker = z.object({
  t: z.literal('choose_striker'),
  seat: z.number().int(),
});

/** The host moves the show on to its next card sooner than it would by itself. Host only. */
export const AdvanceShow = z.object({
  t: z.literal('advance_show'),
});

/** The host moves on from a picked cell's theme and price to the question itself. */
export const ShowQuestion = z.object({
  t: z.literal('show_question'),
});

/** The host plays, pauses or seeks a part's shared clip (D-88); every device follows. */
export const ControlMedia = z.object({
  t: z.literal('control_media'),
  part: z.enum(PLAYBACK_PARTS),
  action: z.enum(PLAYBACK_ACTIONS),
  position: z
    .number()
    .min(0)
    .max(24 * 60 * 60),
});

/** The host moves the question's content on to its next step. */
export const NextStep = z.object({
  t: z.literal('next_step'),
});

/** The host gives the turn to pick to another seated player. */
export const SetPicker = z.object({
  t: z.literal('set_picker'),
  seat: z.number().int(),
});

/** The host settles who picks first when the round opens with the lowest score tied. */
export const ChooseFirst = z.object({
  t: z.literal('choose_first'),
  seat: z.number().int(),
});

export type SetLiveRules = z.infer<typeof SetLiveRules>;
export type SetAccess = z.infer<typeof SetAccess>;
export type PauseGame = z.infer<typeof PauseGame>;
export type RestartGame = z.infer<typeof RestartGame>;
export type JumpToRound = z.infer<typeof JumpToRound>;
export type SetCell = z.infer<typeof SetCell>;
export type SetScore = z.infer<typeof SetScore>;
export type ExplainScores = z.infer<typeof ExplainScores>;
export type MoveSeat = z.infer<typeof MoveSeat>;
export type AcceptName = z.infer<typeof AcceptName>;
export type AddSeat = z.infer<typeof AddSeat>;
export type RemoveSeat = z.infer<typeof RemoveSeat>;
export type SeatChanged = z.infer<typeof SeatChanged>;
export type ChooseStriker = z.infer<typeof ChooseStriker>;
export type AdvanceShow = z.infer<typeof AdvanceShow>;
export type ChooseFirst = z.infer<typeof ChooseFirst>;
export type ShowQuestion = z.infer<typeof ShowQuestion>;
export type SetPicker = z.infer<typeof SetPicker>;
export type NextStep = z.infer<typeof NextStep>;
export type ControlMedia = z.infer<typeof ControlMedia>;
