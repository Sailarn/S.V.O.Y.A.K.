import type { QuestionKind } from '@svoyak/siq';
import type { VerdictOutcome } from './game.ts';
import { MAX_SEATS, type Role } from './rooms.ts';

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
    }
  | { kind: 'score'; subject: string; from: number; to: number; reason?: string }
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
  /** The host changed `subject`'s verdict on a question (D-87): what it was, what it is now,
   *  and what that did to their score (`delta`). */
  | {
      kind: 'verdictChange';
      subject: string;
      theme: string;
      price: number;
      from: { outcome: VerdictOutcome; multiplier: number };
      to: { outcome: VerdictOutcome; multiplier: number };
      delta: number;
    }
  /** A question that ended with nobody scoring on it: which, how, who held the answer at that
   *  moment (when somebody had buzzed and was never judged), who passed — and, once the host
   *  has given it to somebody after all, to whom. */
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
      awarded?: string;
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
      before: number;
      delta: number;
      reason?: string;
      /** The host has changed it since; `delta` is what it is now. */
      changed?: boolean;
    }
  /** A seat the host added or removed; `subject` is who sat in a removed one, if anybody. */
  | { kind: 'seat'; seat: number; subject: string | null }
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
}

/** How many colours there are to tell players apart by: one for each seat a room may have. */
export const PLAYER_COLORS = MAX_SEATS;

/** How much of the feed the room carries, of what people said and of what happened each.
 *  Enough to see what went on while you were making tea, not a transcript. */
export const FEED_KEPT = 100;

/** The feed with its oldest lines dropped past `FEED_KEPT` messages and as many events, each
 *  counted apart, so a busy game never pushes out what people said (D-229). */
export function trimFeed(feed: FeedEntry[]): FeedEntry[] {
  const messages = feed.filter((entry) => entry.kind === 'chat').length;
  const extra = { chat: messages - FEED_KEPT, event: feed.length - messages - FEED_KEPT };
  if (extra.chat <= 0 && extra.event <= 0) return feed;
  return feed.filter((entry) => {
    extra[entry.kind] -= 1;
    return extra[entry.kind] < 0;
  });
}

/** The feed a screen holds, brought up to date by the lines a room update carries — each new
 *  or changed since the update before (D-133): a line it has is replaced where it stands,
 *  a new one goes at the end, and the oldest are dropped as on the server (`trimFeed`). */
export function mergeFeed(feed: FeedEntry[], lines: FeedEntry[]): FeedEntry[] {
  if (lines.length === 0) return feed;
  const changed = new Map(lines.map((entry) => [entry.id, entry]));
  const updated = feed.map((entry) => {
    const replacement = changed.get(entry.id);
    changed.delete(entry.id);
    return replacement ?? entry;
  });
  return trimFeed([...updated, ...changed.values()]);
}
