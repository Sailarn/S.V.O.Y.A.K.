import type { AnswerOption, ContentItem, QuestionKind } from '@svoyak/siq';
import { z } from 'zod';

export const ROOMS_PATH = '/api/rooms';

/** Players join by a six-digit number read out loud; it needs no password (D-41). */
export const PIN_LENGTH = 6;

export const Role = z.enum(['host', 'player', 'watcher']);
export type Role = z.infer<typeof Role>;

/** Only the rules the game needs today. SIGame's full set arrives with the engine.
 *  `thinkSeconds` and `answerSeconds` are two separate clocks (D-54): the table's own time
 *  to produce a buzz, and whoever wins one's own time to answer once they have the floor —
 *  a seat that buzzes in late still gets the full `answerSeconds`, not whatever happened to
 *  be left on the table's own clock. */
export const GameRules = z.object({
  /** Seconds the table has to buzz in before this attempt at the question closes for lack
   *  of one — paused whenever somebody currently holds the floor, so it is spent only on
   *  actual waiting, never on judging or thinking. */
  thinkSeconds: z.number().int().min(5).max(120),
  /** Seconds a seat has to answer once it holds the floor — a fresh window every time,
   *  the same for whoever wins it. */
  answerSeconds: z.number().int().min(5).max(120),
  falseStart: z.boolean(),
  penalty: z.boolean(),
  automatic: z.boolean(),
});
export type GameRules = z.infer<typeof GameRules>;

export const CreateRoom = z.object({
  name: z.string().trim().min(1).max(60),
  password: z.string().max(60).optional(),
  /** The code read out loud. Knowing it is a player's way in, and it never asks for the
   *  password (D-41). */
  pin: z.string().length(PIN_LENGTH).optional(),
  packId: z.string().regex(/^[0-9a-f]{64}$/),
  players: z.number().int().min(2).max(10),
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
}

export interface RoomList {
  rooms: RoomListing[];
}

/** What a person in the room sees about everyone in it. */
export interface SeatView {
  seat: number;
  name: string;
  pic: string | null;
  score: number;
  /** Away means the seat is theirs but they are not connected (D-28). */
  away: boolean;
  /** The name bound to this seat when the game began, when it differs from the current
   *  one — the host reconciles it (D-28). */
  boundName: string | null;
  /** Said they are ready to play. The host can start without them; it is a signal, not
   *  a gate. */
  ready: boolean;
}

/** What happened in the room. The entry carries its pieces, never a finished sentence:
 *  three people in the same room may be reading three different languages (D-37). */
export type FeedEvent = 'joined' | 'left' | 'away' | 'back' | 'kicked' | 'started';

export interface FeedEntry {
  id: string;
  at: number;
  /** Someone talking, or the room itself. */
  kind: 'chat' | 'event';
  who: string;
  /** The words, for a chat line. */
  text?: string;
  event?: FeedEvent;
}

/** How much of the feed the room carries. Enough to see what happened while you were
 *  making tea, not a transcript. */
export const FEED_KEPT = 100;

/** One cell on the board, as everyone at the table sees it. The question's own content —
 *  its text, its media, its answer — is never in this view; it appears only once the cell
 *  is picked, which is a later engine step (`docs/12-question-engine.md`). */
export interface BoardQuestion {
  price: number;
  played: boolean;
}

export interface BoardTheme {
  name: string;
  questions: BoardQuestion[];
}

export interface BoardRound {
  name: string;
  kind: 'normal' | 'final';
  themes: BoardTheme[];
}

/** The buzzers for the open question, once the host arms them (D-30 — nothing advances
 *  until the host says so). `winnerSeat` is set once the ~250ms collection window closes
 *  (D-07, Q-06); null until then, and null forever if nobody buzzed in time — arming again
 *  after that starts a fresh `RaceState` with its own `openedAt`. */
export interface RaceState {
  openedAt: number;
  winnerSeat: number | null;
}

/** The right answer, shown to the whole table once the host judges (`reveal`,
 *  `docs/12-question-engine.md`) — `Question.right` and `Question.answerContent`, kept
 *  apart because a pack often carries one and leaves the other empty. */
export interface RevealedAnswer {
  right: string[];
  content: ContentItem[];
}

/** A `stake` question's auction (D-52), `chooseAnswerer(bid)`
 *  (`docs/12-question-engine.md`): the picker bids first, then the rest of the table in
 *  turn, until one seat is left. */
export interface StakeState {
  /** Seats still bidding, in turn order — the front is whoever acts next. A bid sends its
   *  seat to the back for another turn; a pass drops it out entirely. The auction ends the
   *  instant this shrinks to one seat. */
  turn: number[];
  /** Null until the picker's own opening bid — nobody may pass before that. */
  highBid: number | null;
  highBidder: number | null;
  /** The pack's own bid range (D-52) — a pack that sets none uses the board's own price as
   *  both `minimum` and `step`. `maximum` is `null` for no ceiling, never `Infinity`: this
   *  crosses the wire as JSON, which has no way to say that. */
  minimum: number;
  maximum: number | null;
  step: number;
}

/** A `forAll` question's simultaneous answer (`docs/12-question-engine.md`): every seated
 *  player answers at once, out loud, and the host works through them one at a time —
 *  `chooseAnswerer(all)`, no race, no turn order. */
export interface AllAnswerState {
  /** Seats not yet judged. The question closes and reveals itself the moment this empties. */
  pending: number[];
}

/** A `stakeAll` question's private stake (D-52): every seated player picks their own share
 *  of their own score before the content shows, then judging becomes `AllAnswerState`'s own
 *  shape — the same list, once every seat has staked. */
export interface StakeAllState {
  /** Seats that have not yet chosen a stake. The question's own content stays hidden from
   *  the table until this empties. */
  pending: number[];
  /** Each seat's own chosen stake, once submitted. */
  stakes: Record<number, number>;
}

/** The cell a pick just opened, by its place on the current round's board, and what the
 *  whole table sees while it runs — `Question.prompt`, in pack order (the `showContent`
 *  step, `docs/12-question-engine.md`). Never the answer up front: that is `reveal`,
 *  null until the host's verdict closes the question one way or the other. */
export interface OpenQuestion {
  themeIndex: number;
  questionIndex: number;
  /** The pack's own type for this cell — most are `simple`, but the client needs to tell
   *  them apart to show each one's own rules (`noRisk`'s reject button never costs
   *  anything, whatever the room's own penalty rule says; more of this arrives type by
   *  type, stage 2). */
  kind: QuestionKind;
  prompt: ContentItem[];
  /** Present when the pack offers a lettered choice instead of a spoken answer — shown
   *  alongside the prompt from the moment the question opens, the same `showContent` step
   *  (`docs/12-question-engine.md`). Answering it is still the existing buzz-and-judge
   *  flow; this only supplies the choices themselves, which nothing showed before. */
  options?: AnswerOption[];
  /** Server time the cell was picked — the one reference every viewer's own media element
   *  seeks against, so a video or clip that autoplays lands at roughly the same point for
   *  everyone regardless of whose connection loaded it fastest. */
  shownAt: number;
  /** Null until the host arms the buzzers for this question. */
  race: RaceState | null;
  /** Seats shut out of this question — a false start, or a wrong answer already judged.
   *  Stays until the question closes. */
  lockedOut: number[];
  /** The subset of `lockedOut` shut out by a false start specifically, rather than a wrong
   *  answer — the two look and read differently to the seat itself: a rules violation
   *  against a plain wrong guess. */
  falseStarts: number[];
  /** Labels from `options` already tried and found wrong (`select_answer`) — stays lit for
   *  the rest of the question, even once the buzzers reopen for someone else, so whoever
   *  answers next can see what is already ruled out. Empty for a question with no options
   *  at all, the same as for one nobody has gotten wrong yet. */
  wrongLabels: string[];
  /** The table's own `thinkSeconds` clock — how long it has to produce a buzz before this
   *  attempt at the question closes for lack of one (D-54). Set on the first arm, and
   *  pushed forward (never restarted) by however long each pause (`pausedAt`) lasts, so the
   *  total buzzing-in opportunity a question gets is fixed for its whole life, whichever
   *  seat ends up spending it. Null until armed once, and always null for `secret`/`stake`
   *  (handed to one seat directly, no race at all) and `forAll`/`stakeAll` (everyone already
   *  has the floor). Informational only (D-30: the host still judges by hand) except for
   *  one thing it gates: a wrong verdict only reopens the buzzers while this is still ahead
   *  of the clock — past it, the question closes instead, the same as if everyone had
   *  already tried. */
  thinkDeadline: number | null;
  /** Server time `thinkDeadline` paused at — set the instant nobody is left actively
   *  waiting for a *new* buzz: a seat winning the race, or the collection window closing
   *  with nobody in it. Cleared, and `thinkDeadline` pushed forward by exactly how long
   *  this lasted, the moment `armBuzzers` reopens the race. Null the rest of the time. */
  pausedAt: number | null;
  /** Whoever currently holds the floor's own `answerSeconds` clock — a fresh window set the
   *  instant they get it (a won buzz race, a `secret` hand-over, a resolved `stake`
   *  auction), the same length for every answerer regardless of how much of `thinkDeadline`
   *  was left when they won it. Unlike `thinkDeadline` this is never extended or paused:
   *  discarded the moment they are judged, and null again until the next seat gets the
   *  floor. Null the whole time for `forAll`/`stakeAll` (`judgeSeatAnswer` keeps no clock
   *  at all). */
  answerDeadline: number | null;
  /** Present for a `stake` question from the moment it is picked until the auction ends —
   *  `race` stays null the whole time; the auction's own winner is what sets it, the same
   *  spot a won buzzer race or a `secret` hand-over reaches. */
  stake?: StakeState;
  /** Present for a `forAll` question for as long as any seat is still unjudged — `race`
   *  stays null the whole time; there is no floor to give, everyone already has it. */
  allAnswer?: AllAnswerState;
  /** Present for a `stakeAll` question until every seat has staked — `allAnswer` takes over
   *  from there, for judging, the moment this empties. */
  stakeAll?: StakeAllState;
  /** Set once the question is decided: a right answer, every seated player having tried,
   *  or the host giving up on it outright. Still `open` after this — the board only comes
   *  back once the host moves on (a later step, D-30: nothing advances by itself). */
  reveal: RevealedAnswer | null;
}

/** The game, as an actor on the server: the board and whose turn it is. Scores live on
 *  `RoomView.seats`, not duplicated here. The buzzer race is a later engine step and
 *  arrives with the fields that use it (D-38 — no schema versioning is owed before v1, so
 *  this grows in place rather than all at once). */
export interface GameView {
  rounds: BoardRound[];
  roundIndex: number;
  /** The seat whose turn it is to choose the next question. Null once nobody is left to
   *  take a turn. */
  pickerSeat: number | null;
  /** The cell just picked, open for the whole table. Null between questions. */
  open: OpenQuestion | null;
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
}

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
