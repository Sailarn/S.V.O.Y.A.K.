import type { QuestionKind } from '@svoyak/siq';
import type { VerdictOutcome } from './game.ts';
import type { Role } from './rooms.ts';

/** What happened in the room. The entry carries its pieces, never a finished sentence:
 *  three people in the same room may be reading three different languages (D-37). */
export type FeedEvent =
  | 'joined'
  | 'left'
  | 'seatReleased'
  | 'seatTaken'
  | 'away'
  | 'back'
  | 'kicked'
  | 'started'
  | 'restarted'
  | 'paused'
  /** The server's owner paused every game (D-169). */
  | 'serverPaused'
  | 'resumed'
  | 'scoreChanged'
  | 'seatsChanged'
  | 'seatAdded'
  | 'seatRemoved'
  | 'verdict'
  | 'roundStarted'
  | 'roundJumped'
  | 'mediaSoundChanged'
  | 'falseStartChanged'
  | 'themeStruck'
  | 'autoPicked'
  | 'autoPaused'
  | 'autoPauseChanged'
  | 'passwordChanged'
  | 'listedChanged'
  | 'voiceLinkChanged'
  | 'appealStarted'
  | 'appealAccepted'
  | 'appealRejected'
  | 'appealRightChanged'
  | 'pickerChanged'
  | 'verdictChanged'
  /** The host judged an answer inside a module (D-155): the module scores it itself. */
  | 'moduleJudged'
  /** A seat's points from a module cell, once the host accepted its result (D-225). */
  | 'moduleScore'
  | 'unscored'
  /** A question came up: the heading its score lines stand under (D-231). */
  | 'question'
  | 'nameAccepted'
  | 'preloaded';

/** How a question that nobody scored on came to its end. */
export type UnscoredEnding = 'skipped' | 'timeUp' | 'passed' | 'wrong';

/** What an event carries beyond who did it — names and numbers, never a sentence (D-37). */
export type FeedDetail =
  /** A verdict on `subject`'s answer: what it did to their score (`delta`, possibly 0),
   *  from what (`before`), and which question it was. */
  | {
      kind: 'verdict';
      subject: string;
      /** The seat judged, and the kind of question — what changing it later needs (D-87). */
      seat: number;
      questionKind: QuestionKind;
      /** The round it was given in, counted from 0 — for the statistics (D-92). */
      round: number;
      outcome: VerdictOutcome;
      /** The host has changed it since; the fields above are what it is now. */
      changed?: boolean;
      before: number;
      delta: number;
      /** The host's multiplier on this verdict (1 when none was set). */
      multiplier: number;
      theme: string;
      price: number;
      /** The host gave it from the question's heading, after the question was over. */
      given?: boolean;
    }
  /** A question that came up, and what it is played for: the heading of its score lines. */
  | {
      kind: 'question';
      theme: string;
      price: number;
      questionKind: QuestionKind;
      /** The round it was played in, counted from 0. */
      round: number;
      /** Where it stands on that round's board; missing in a line from before it was kept. */
      cell?: { themeIndex: number; questionIndex: number };
      /** It has ended: the host may give points for it to somebody with no line under it. */
      over?: boolean;
    }
  /** A seat's total the host typed over. The seat and the round are what changing the line
   *  later needs; a line from before there was a way to has neither. */
  | {
      kind: 'score';
      subject: string;
      seat?: number;
      round?: number;
      from: number;
      to: number;
      reason?: string;
      changed?: boolean;
    }
  /** An appeal (D-151): `subject` is whose answer is disputed; `mine` when they appealed
   *  their own. */
  | { kind: 'appeal'; subject: string; mine: boolean }
  /** The host let `subject` appeal, or took the right away. */
  | { kind: 'appealRight'; subject: string; allowed: boolean }
  /** A round, counted from 1, and its name in the pack. */
  | { kind: 'round'; number: number; name: string }
  /** A room switch the host flipped, and where it now stands. */
  | { kind: 'switch'; on: boolean }
  /** The false-start rule as the host just set it. */
  | { kind: 'falseStart'; on: boolean; seconds: number }
  /** The host gave the turn to pick to `subject`. */
  | { kind: 'picker'; subject: string }
  /** A score line of `subject`'s was changed (D-87, D-231): how it was judged before and now,
   *  if it was, and what that did to their score (`delta`). */
  | {
      kind: 'verdictChange';
      subject: string;
      from: { outcome: VerdictOutcome | null };
      to: { outcome: VerdictOutcome | null };
      delta: number;
    }
  /** A question that ended with nobody scoring on it: which, how, who held the answer at that
   *  moment (when somebody had buzzed and was never judged), and who passed. */
  | {
      kind: 'unscored';
      theme: string;
      price: number;
      questionKind: QuestionKind;
      /** The round it was played in, counted from 0. */
      round: number;
      ending: UnscoredEnding;
      holder: string | null;
      passed: string[];
    }
  /** The host took the name a seat's player goes by now as the seat's own. */
  | { kind: 'renamed'; seat: number; from: string; to: string }
  /** A question the server picked because the picker's time ran out. */
  | { kind: 'cell'; theme: string; price: number }
  /** A final theme struck off, and by whom. */
  | { kind: 'strike'; subject: string; theme: string }
  /** `subject` moved from seat `from` to seat `to`; `other`, when somebody sat there,
   *  went the other way. */
  | { kind: 'seats'; subject: string; other: string | null; from: number; to: number }
  /** The host's verdict on `subject`'s answer inside a module: no score yet — the module's
   *  result, once accepted, moves the scores (D-153). `quiet` when the module sounds its own
   *  verdicts. */
  | { kind: 'moduleJudged'; subject: string; outcome: 'right' | 'wrong'; quiet?: boolean }
  /** A seat's points from a module cell the host accepted (D-225): which cell, what they did
   *  to the score, the module's own note — and, like a verdict, the host may change them. */
  | {
      kind: 'moduleScore';
      subject: string;
      seat: number;
      /** The round it was played in, counted from 0. */
      round: number;
      theme: string;
      price: number;
      questionKind?: QuestionKind;
      /** The answer the host marked the line as; none until they do (D-231). */
      outcome?: VerdictOutcome;
      before: number;
      delta: number;
      reason?: string;
      /** The host has changed it since; `delta` is what it is now. */
      changed?: boolean;
    }
  /** A seat the host added or removed; `subject` is who sat in a removed one, if anybody. */
  | { kind: 'seat'; seat: number; subject: string | null }
  /** Somebody who dropped is back (`back`), after this long. */
  | { kind: 'absence'; seconds: number }
  /** Somebody's screen has loaded a round's media (D-134): the round, counted from 1, and
   *  how many of its files would not load. */
  | { kind: 'preload'; round: number; failed: number };

export interface FeedEntry {
  id: string;
  at: number;
  /** Someone talking, or the room itself. */
  kind: 'chat' | 'event';
  who: string;
  /** The words, for a chat line. */
  text?: string;
  event?: FeedEvent;
  detail?: FeedDetail;
  /** Who a chat line's speaker is in the room. */
  role?: Role;
  /** The colours of the players the line names, by name, as they were when it was written:
   *  each one of `PLAYER_COLORS`, counted from 0. */
  colors?: Record<string, number>;
  /** The heading (`question`) of the question the line belongs to. */
  question?: string;
  /** The host can no longer change it: its seat is gone, or the game was started over. */
  closed?: boolean;
}
