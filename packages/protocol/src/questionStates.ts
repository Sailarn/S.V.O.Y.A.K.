import type { ContentItem } from '@svoyak/siq';
import type { PointSpot, RightPoint } from './points.ts';

/** The answer as the host reads it (D-97): lines to accept, and the pack's lines not to. */
export interface HostAnswer {
  right: string[];
  wrong: string[];
  /** A picture-point question's right spot, for the host to see on the picture before
   *  anyone taps. */
  spot?: RightPoint;
}

/** How the host judges an answer (D-87), in the order the host's buttons show them: right,
 *  pass — nobody scores, and the question ends there with its answer shown — or wrong. */
export const VERDICT_OUTCOMES = ['right', 'pass', 'wrong'] as const;
export type VerdictOutcome = (typeof VERDICT_OUTCOMES)[number];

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
