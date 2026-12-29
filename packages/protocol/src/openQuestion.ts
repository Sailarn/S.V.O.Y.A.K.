import type { AnswerOption, ContentItem, QuestionKind } from '@svoyak/siq';
import type { Appealable, AppealState } from './appeals.ts';
import type { OpenModule } from './moduleCell.ts';
import type { NumberQuestion } from './numbers.ts';
import type { Playback } from './playback.ts';
import type { PointQuestion } from './points.ts';
import type {
  AllAnswerState,
  HostAnswer,
  RaceState,
  RevealedAnswer,
  SecretPriceState,
  StakeAllState,
  StakeState,
  VerdictOutcome,
} from './questionStates.ts';

/** A step's text being read out: shown from `startedAt` to all of it at `until`. */
export interface TextReading {
  step: number;
  startedAt: number;
  until: number;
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
  /** The host let everyone go back to the steps before the one on screen (D-194). */
  lookBack?: true;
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
  /** The text of the step on screen coming up as it is read (the room's `partialText`):
   *  which step, the server time it started and the time it is all shown. */
  reading?: TextReading;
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
  /** Each seat's press in the latest buzzer race, in milliseconds after the buzzers opened,
   *  by seat — a press after the race was won included, so a card can show how close it
   *  came. Cleared when the buzzers open again. */
  presses?: Record<number, number>;
  /** Seats shut out of this question — a false start, or a wrong answer already judged.
   *  Stays until the question closes. */
  lockedOut: number[];
  /** Seats that passed on this question (D-82): they do not know it and will not buzz. Once
   *  every seated player has passed or tried, it ends with nobody scoring. */
  passed: number[];
  /** Seats passed for being away (D-222): still gone at halfway through the think time, so
   *  out of this question for good, back or not. */
  awayPassed?: number[];
  /** Seats whose current lock in `falseStartUntil` came from coming back after being away
   *  (D-222), not from a false start: the same lock, told apart only on their screen. */
  backUntil?: Record<number, number>;
  /** Seats whose button a false start has locked, and the server time the lock runs out
   *  (D-69) — pressed before the buzzers opened, so held for a moment, never shut out of
   *  the question. A lock that has run out may linger here; only `until > now` counts. */
  falseStartUntil: Record<number, number>;
  /** Labels from `options` already tried and found wrong (`select_answer`) — stays lit for
   *  the rest of the question, even once the buzzers reopen for someone else, so whoever
   *  answers next can see what is already ruled out. Empty for a question with no options
   *  at all, the same as for one nobody has gotten wrong yet. */
  wrongLabels: string[];
  /** How many of `wrongLabels` its price has fallen for (the room's `fallingPrice`, D-244):
   *  counted only once the question goes on for the rest. Absent while it is worth all of it. */
  priceDrops?: number;
  /** Present on a picture-point question (D-106): answered by a spot on its picture, judged
   *  by the tolerance, every judged tap kept for the table to see. */
  point?: PointQuestion;
  /** A picture-point question its pack broke — no picture, or a right answer that is no
   *  spot: it plays as a plain one, and the host is told (D-106). */
  pointBroken?: true;
  /** Present on a number question: answered by a number, judged by the pack's deviation,
   *  every judged guess kept for the table to see. */
  number?: NumberQuestion;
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
