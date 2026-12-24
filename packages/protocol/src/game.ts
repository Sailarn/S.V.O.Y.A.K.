import type { ContentItem } from '@svoyak/siq';
import type { BoardRound } from './boardView.ts';
import type { OpenQuestion } from './openQuestion.ts';

// The game's view, as every screen gets it. Its parts — the board, the shared playback, the
// open question and the states it moves through — are in files of their own, and exported
// from here as one.
export * from './boardView.ts';
export * from './openQuestion.ts';
export * from './playback.ts';
export * from './questionStates.ts';

/** SIGame's final, while it is on the board (D-73): who plays it, and whose turn it is to
 *  strike a theme — more than one seat when they are tied, for the host to settle. */
export interface FinalView {
  seats: number[];
  strikers: number[];
  /** Whose strike took each theme off, by the theme's index. */
  struckBy?: Record<number, number>;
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
