import type { QuestionKind } from '@svoyak/siq';
import { z } from 'zod';
import type { GameView, VerdictOutcome } from './game.ts';
import { SoundMap } from './sounds.ts';
import type { GameStats } from './stats.ts';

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
  /** An early press — before the buzzers open — locks that seat's button for a while
   *  (`falseStartSeconds`), then lets it press again (D-69). Off: an early press is ignored. */
  falseStart: z.boolean(),
  falseStartSeconds: z.number().int().min(1).max(10),
  penalty: z.boolean(),
  automatic: z.boolean(),
  /** Only the watcher role plays sound by default; host and players start muted (D-57).
   *  Any device that touches its own volume keeps it from then on, whatever this says. */
  watchersOnlySound: z.boolean(),
  /** A final played SIGame's way (D-73) takes only players with a score above zero; on,
   *  every seated player plays it. Set before the start. */
  finalForEveryone: z.boolean(),
  /** SIGame's final plays every theme, not just the one struck down to: after each, the
   *  striking starts over among the themes left (D-145). Off, absent included. Set before the
   *  start. */
  finalAllThemes: z.boolean().optional(),
  /** How a buzzer race is settled (D-152): `first` — the earliest press, by each phone's own
   *  time (D-07), the default, absent included; `random` — SIGame's `RandomWithinInterval`,
   *  anyone who pressed within a short window of the first press, drawn at random. Set
   *  before the start. */
  buzzerMode: z.enum(['first', 'random']).optional(),
  /** `classic` — the right answer takes the turn to pick, the default, absent included;
   *  `turns` — SIGame's turn-taking (`GameMode.TurnTaking`, D-152): the turn passes along the
   *  seats after every question, and each ordinary question is the picker's own, no risk.
   *  Set before the start. */
  gameMode: z.enum(['classic', 'turns']).optional(),
  /** Players may appeal a verdict and the table votes (D-151); on — the default, absent
   *  included — or off. Set before the start. */
  appeals: z.boolean().optional(),
  /** A seated player dropping off or leaving mid-game pauses it for everyone (D-76). The
   *  host may switch it while the game runs. */
  autoPause: z.boolean(),
  /** Which sound each moment of the game plays (D-89, D-103): set by the host's device,
   *  through the room's own sound map, at creation and mid-game. */
  soundMap: SoundMap,
});
export type GameRules = z.infer<typeof GameRules>;

/** The rules the host may change while the game is running (D-57). Everything else in
 *  `GameRules` is set before the start and stays as it was. */
export const LiveRules = GameRules.pick({
  watchersOnlySound: true,
  falseStart: true,
  falseStartSeconds: true,
  autoPause: true,
});
export type LiveRules = z.infer<typeof LiveRules>;

/** A room's seats, fewest to most — at its start and as the host adds or removes them. */
export const MIN_SEATS = 2;
export const MAX_SEATS = 10;

export const PASSWORD_MAX = 60;

/** A link to the table's own voice chat (Discord, Meet, Telegram…), shown to everyone on the
 *  opening and round-end screens (D-152). Only `https:` — it is opened from every screen. */
export const VoiceLink = z
  .string()
  .trim()
  .max(300)
  .url()
  .refine((link) => link.startsWith('https://'));

export const CreateRoom = z.object({
  name: z.string().trim().min(1).max(60),
  password: z.string().max(PASSWORD_MAX).optional(),
  /** Whether the game is in the join screen's list. Off — the default — it is private:
   *  reachable by link or PIN only (D-152). */
  listed: z.boolean().optional(),
  voiceLink: VoiceLink.optional(),
  /** The code read out loud. Knowing it is a player's way in, and it never asks for the
   *  password (D-41). */
  pin: z.string().length(PIN_LENGTH).optional(),
  packId: z.string().regex(/^[0-9a-f]{64}$/),
  players: z.number().int().min(MIN_SEATS).max(MAX_SEATS),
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
  endedAt: number | null;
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
export type FeedEvent =
  | 'joined'
  | 'left'
  | 'seatReleased'
  | 'away'
  | 'back'
  | 'kicked'
  | 'started'
  | 'restarted'
  | 'paused'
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
}

/** How much of the feed the room carries. Enough to see what happened while you were
 *  making tea, not a transcript. */
export const FEED_KEPT = 100;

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
  /** Who did what, round by round (D-92) — empty until the first verdict. */
  stats: GameStats;
  /** The host has put the game's QR code, PIN and link on every screen (D-99). */
  shareShown: boolean;
  /** In the join screen's list, or private: by link or PIN only (D-152). */
  listed: boolean;
  /** Seats the host has taken the right to appeal from (D-151). */
  appealBarred: number[];
  voiceLink: string | null;
  /** The room's password — in the host's own view only, for the tools to show and change. */
  password?: string;
}
