import type { AnswerOption, ContentItem, QuestionKind } from '@svoyak/siq';
import type { Appealable, AppealState } from './appeals.ts';
import type { OpenModule } from './moduleCell.ts';
import type { PointQuestion, PointSpot } from './points.ts';

/** The answer as the host reads it (D-97): lines to accept, and the pack's lines not to. */
export interface HostAnswer {
  right: string[];
  wrong: string[];
}

/** One cell on the board, as everyone at the table sees it. The question's own content —
 *  its text, its media, its answer — is never in this view; it appears only once the cell
 *  is picked, which is a later engine step (`docs/12-question-engine.md`). */
export interface BoardQuestion {
  price: number;
  played: boolean;
}

/** How the host judges an answer (D-87), in the order the host's buttons show them: right,
 *  pass — nobody scores, and the question ends there with its answer shown — or wrong. */
export const VERDICT_OUTCOMES = ['right', 'pass', 'wrong'] as const;
export type VerdictOutcome = (typeof VERDICT_OUTCOMES)[number];

/** One part's shared playback (D-88) — the question's clip on screen, or the answer's —
 *  which every device follows and only the host moves: playing or paused, and where it
 *  stood (`at`, in seconds) at a moment on the server's clock (`anchoredAt`). A buzzer's
 *  winner answering holds it (`heldSince`), as a pause does. */
export interface Playback {
  playing: boolean;
  at: number;
  anchoredAt: number;
  heldSince: number | null;
}

/** A change the host makes to a part's playback (D-88): play from a point (a replay is
 *  play from 0), pause at one, or seek to one, playing or not. */
export const PLAYBACK_ACTIONS = ['play', 'pause', 'seek'] as const;
export type PlaybackAction = (typeof PLAYBACK_ACTIONS)[number];

/** Which part's playback: the question's clip on screen, or the answer's. */
export const PLAYBACK_PARTS = ['question', 'answer'] as const;
export type PlaybackPart = (typeof PLAYBACK_PARTS)[number];

export interface BoardTheme {
  name: string;
  /** The author's note on the theme, for the whole table. */
  comment?: string;
  /** Its questions open one after another, in the pack's order (D-128). */
  sequential?: true;
  questions: BoardQuestion[];
}

export interface BoardRound {
  name: string;
  kind: 'normal' | 'final';
  /** The author's note on the round, for the whole table. */
  comment?: string;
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
  /** The author's note on the question, shown with its answer. */
  comment?: string;
  /** The right spot, on a picture-point question (D-106). */
  point?: PointSpot;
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

/** What a `secret` question is worth (D-58), SIGame's own reading of the pack's price: a
 *  fixed amount decided the moment the cell is picked, or a choice the answerer makes right
 *  after the hand-over — any amount from `minimum` to `maximum` that is the minimum plus a
 *  whole number of `step`s or the maximum itself (`step` 0: any amount at all). "The round's
 *  lowest or highest price" is the same shape with `step` set to the whole distance
 *  between the two, so only the ends are allowed. */
export interface SecretPriceState {
  minimum: number;
  maximum: number;
  step: number;
  /** Null until the answerer (or the host, for them) chooses — the question's own content
   *  and the answer clock both wait for it. */
  chosen: number | null;
}

/** A `forAll` question's simultaneous answer (`docs/12-question-engine.md`): every seated
 *  player answers at once and the host marks each answer as it comes — `chooseAnswerer(all)`,
 *  no race, no turn order. */
export interface AllAnswerState {
  /** Seats taking part, until the question is decided. */
  pending: number[];
  /** The host's silent verdicts (D-132), the host's alone to see and changeable until the
   *  reveal: nothing scores until every seat has one, or the host sums up. */
  marks?: Record<number, SeatMark>;
}

/** The host's verdict on one seat of an everyone-answers question, kept until the reveal. */
export interface SeatMark {
  outcome: VerdictOutcome;
  multiplier: number;
}

/** A `stakeAll` question's private stake (D-52): every seated player picks their own share
 *  of their own score before the content shows, then judging becomes `AllAnswerState`'s own
 *  shape — the same list, once every seat has staked. */
export interface StakeAllState {
  /** Every seat taking part, whether or not it has staked yet — public, so who has staked
   *  never depends on seeing the stakes, which stay private until judged (D-71). */
  seats: number[];
  /** Seats that have not yet chosen a stake. The question's own content stays hidden from
   *  the table until this empties. */
  pending: number[];
  /** Each seat's own chosen stake, once submitted — to anyone but the host and that seat,
   *  only once the seat has been judged. */
  stakes: Record<number, number>;
}

/** The cell a pick just opened, by its place on the current round's board, and what the
 *  whole table sees while it runs — `Question.prompt`, in pack order (the `showContent`
 *  step, `docs/12-question-engine.md`). Never the answer up front: that is `reveal`,
 *  null until the host's verdict closes the question one way or the other. */
export interface OpenQuestion {
  /** A module cell's own (D-153): what the module decides, as far as this screen may see it. */
  module?: OpenModule;
  themeIndex: number;
  questionIndex: number;
  /** The pack's own type for this cell — most are `simple`, but the client needs to tell
   *  them apart to show each one's own rules (`noRisk`'s reject button never costs
   *  anything, whatever the room's own penalty rule says; more of this arrives type by
   *  type, stage 2). */
  kind: QuestionKind;
  prompt: ContentItem[];
  /** The author's note for the host alone; never sent to anyone else. */
  hostNote?: string;
  /** The pack's own type for this question, when it is none the game knows: it plays as a
   *  plain one, and the host is told (D-105). */
  unknownType?: string;
  /** The answer as the host reads it while the question is on (D-97): its words only — what
   *  to accept (the short right answers and the detailed answer's text) and what not to (the
   *  pack's wrong answers), never a picture or a clip. For the host alone; everyone else
   *  learns it at the reveal. */
  hostAnswer?: HostAnswer;
  /** Seconds to answer this one question, over the room's own clock (`answerDuration`). */
  answerSeconds?: number;
  /** Which step of the content is on screen (D-80), counted from 0. */
  step: number;
  /** Server time that step came up; null until the content is first on screen. Media in it
   *  syncs against this. */
  stepStartedAt: number | null;
  /** The shared playback of the clip on screen in the current step (D-88). */
  playback: Playback;
  /** The shared playback of the answer's own clip, from the moment the answer is shown. */
  answerPlayback: Playback | null;
  /** Server time a timed step moves on by itself; null for the last step, a step that
   *  waits for its media to end, or before the content is on screen. */
  stepUntil: number | null;
  /** Present when the pack offers a lettered choice instead of a spoken answer — shown
   *  alongside the prompt from the moment the question opens, the same `showContent` step
   *  (`docs/12-question-engine.md`). Answering it is still the existing buzz-and-judge
   *  flow; this only supplies the choices themselves, which nothing showed before. */
  options?: AnswerOption[];
  /** The picked cell's theme and price are on screen, the question itself not yet (D-77):
   *  nothing about it can be played until the host moves on to it. */
  announcing: boolean;
  /** While announcing, a special question's own card is up after its theme and price (D-84):
   *  its type, and in a line what that means. */
  kindAnnounced: boolean;
  /** An ordinary question played as the picker's own in a turn-taking game (D-152): no risk,
   *  and no card of its own — every question of such a game is one. */
  turn?: true;
  /** Server time the question itself came up — the one reference every viewer's own media element
   *  seeks against, so a video or clip that autoplays lands at roughly the same point for
   *  everyone regardless of whose connection loaded it fastest. */
  shownAt: number;
  /** Null until the host arms the buzzers for this question. */
  race: RaceState | null;
  /** The pack's background audio while it plays (`placement="background"`, SIGame's default
   *  for audio, set not to wait for its end): which content item, on a playback of its own
   *  that runs on under the steps after it — held for an answer like any clip — until a later
   *  step brings a clip of its own. */
  background?: { index: number; playback: Playback };
  /** An appeal against a verdict on this question, while its vote runs (D-151). */
  appeal?: AppealState;
  /** Seats that have appealed this question already — each may once. */
  appealed?: number[];
  /** Who may appeal now (D-151) — added to each view by the server, never stored. */
  appealable?: Appealable;
  /** Seats shut out of this question — a false start, or a wrong answer already judged.
   *  Stays until the question closes. */
  lockedOut: number[];
  /** Seats that passed on this question (D-82): they do not know it and will not buzz. Once
   *  every seated player has passed or tried, it ends with nobody scoring. */
  passed: number[];
  /** Seats whose button a false start has locked, and the server time the lock runs out
   *  (D-69) — pressed before the buzzers opened, so held for a moment, never shut out of
   *  the question. A lock that has run out may linger here; only `until > now` counts. */
  falseStartUntil: Record<number, number>;
  /** Labels from `options` already tried and found wrong (`select_answer`) — stays lit for
   *  the rest of the question, even once the buzzers reopen for someone else, so whoever
   *  answers next can see what is already ruled out. Empty for a question with no options
   *  at all, the same as for one nobody has gotten wrong yet. */
  wrongLabels: string[];
  /** Present on a picture-point question (D-106): answered by a spot on its picture, judged
   *  by the tolerance, every judged tap kept for the table to see. */
  point?: PointQuestion;
  /** A picture-point question its pack broke — no picture, or a right answer that is no
   *  spot: it plays as a plain one, and the host is told (D-106). */
  pointBroken?: true;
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
  /** Present for a cat in the bag, of any variant, from the moment it is picked. */
  secretPrice?: SecretPriceState;
  /** The cat's own theme, when the pack gives it one: it plays under that name once handed
   *  over (announced before the hand-over for a public-price cat). */
  secretTheme?: string;
  /** The cat may stay with its picker (`selectionMode` `any`, D-105); without it, it goes
   *  to somebody else. */
  secretKeepable?: boolean;
  /** Present for a `forAll` question for as long as any seat is still unjudged — `race`
   *  stays null the whole time; there is no floor to give, everyone already has it. */
  allAnswer?: AllAnswerState;
  /** Present for a `stakeAll` question until every seat has staked — `allAnswer` takes over
   *  from there, for judging, the moment this empties. */
  stakeAll?: StakeAllState;
  /** What each seat typed as its answer (D-72) — everyone, for an everyone-answers
   *  question; the seat holding the floor, when it chose to type rather than speak. To
   *  anyone but the host and that seat, `null` until the seat is judged: it has sent
   *  something, and nobody may see what yet (D-71). */
  answers: Record<number, string | null>;
  /** The verdict on each seat judged so far in this question — public, so every seat's card
   *  can show right or wrong and what it moved, one by one as the host judges. */
  verdicts: Record<number, { outcome: VerdictOutcome; delta: number }>;
  /** Set once the question is decided: a right answer, every seated player having tried,
   *  or the host giving up on it outright. Still `open` after this — the board only comes
   *  back once the host moves on (a later step, D-30: nothing advances by itself). */
  reveal: RevealedAnswer | null;
}

/** The game, as an actor on the server: the board and whose turn it is. Scores live on
 *  `RoomView.seats`, not duplicated here. The buzzer race is a later engine step and
 *  arrives with the fields that use it (D-38 — no schema versioning is owed before v1, so
 *  this grows in place rather than all at once). */
/** SIGame's final, while it is on the board (D-73): who plays it, and whose turn it is to
 *  strike a theme — more than one seat when they are tied, for the host to settle. */
export interface FinalView {
  seats: number[];
  strikers: number[];
}

/** The show's opening, SIGame's way (D-74): the pack, every theme of the game, the round,
 *  its themes one by one, then who picks first. A round that is over gets a card of its own
 *  first (`roundEnd`, D-92): its results, until the host starts the next. */
export type ShowStep =
  | 'package'
  | 'gameThemes'
  | 'round'
  | 'roundThemes'
  | 'chooseFirst'
  | 'roundEnd';

export interface ShowState {
  step: ShowStep;
  /** Server time this step began — the round's themes appear one by one from it. */
  startedAt: number;
  /** Server time this step moves on by itself; null for one that waits for the host
   *  (choosing who picks first). The host's «Далі» moves on sooner. */
  until: number | null;
  /** Who may pick first, for the host to choose among: the lowest scores, tied. */
  candidates: number[];
}

/** What the show says about the pack itself, and every theme it holds. */
export interface PackIntro {
  name: string;
  authors: string[];
  date?: string;
  comment?: string;
  /** The pack's own picture, shown with its name and authors. */
  logo?: ContentItem;
  /** Every theme of the game, in pack order, the final's included. */
  themes: string[];
}

/** How long the picker has to choose a question before the server chooses one for them,
 *  at random (D-75). */
export const PICK_SECONDS = 60;

export interface GameView {
  rounds: BoardRound[];
  roundIndex: number;
  /** The seat whose turn it is to choose the next question. Null once nobody is left to
   *  take a turn. */
  pickerSeat: number | null;
  /** The cell just picked, open for the whole table. Null between questions. */
  open: OpenQuestion | null;
  /** Server time the host paused the game at, null while it runs. A pause freezes the
   *  players only — their clocks stop and their moves are ignored; the host keeps every
   *  control. */
  pausedSince: number | null;
  /** Whose dropping off paused the game (D-76); null when the host paused it, or it runs. */
  pausedFor: string | null;
  /** Present while the round on the board is a final played SIGame's way (D-73). */
  final: FinalView | null;
  /** The show's opening while it runs (D-74); null the rest of the game. */
  show: ShowState | null;
  intro: PackIntro;
  /** Server time the picker's turn runs out at, while the board waits on them (D-75): the
   *  server then picks a question at random. Null the rest of the time. */
  pickDeadline: number | null;
}
