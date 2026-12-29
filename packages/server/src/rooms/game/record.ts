import type {
  BoardQuestion,
  BoardRound,
  GameView,
  OpenQuestion,
  PackIntro,
  RecapLine,
  ShowState,
} from '@svoyak/protocol';
import type { Pack, Question } from '@svoyak/siq';
import type { PauseCause, PausedTotals } from './pauseTotals.ts';

/** The game, held on the server as one actor per room. It is written into the room record
 *  and persisted the same way (`store.ts`), so it survives a restart exactly like the
 *  room around it — the client is never the one holding the truth. */
export interface GameRecord {
  rounds: BoardRound[];
  roundIndex: number;
  pickerSeat: number | null;
  open: OpenQuestion | null;
  /** Server time the host paused at; null while the game runs. */
  pausedSince: number | null;
  /** Whose dropping off paused the game (D-76); null when the host paused it. */
  pausedFor: string | null;
  /** Who stopped the running pause: the host, or the game itself (a drop, the server). */
  pauseCause?: PauseCause;
  /** How long the game has been paused, by cause, over the pauses already ended. */
  pausedTotals?: PausedTotals;
  /** SIGame's final once it has started (D-73): stays with the game, so moving between
   *  rounds and back resumes it where it stood. */
  final: FinalState | null;
  /** The show's opening while it runs (D-74); null the rest of the game. */
  show: ShowState | null;
  /** The pack as the show introduces it. */
  intro: PackIntro;
  /** When the picker's turn runs out, while the board waits on them (D-75). */
  pickDeadline: number | null;
  /** What each module cell's module says was played in it (D-240), by the cell's key. */
  recaps?: Record<string, RecapLine[]>;
  /** SIGame's turn-taking (D-152): the turn passes along the seats after every question. */
  turnTaking?: true;
  /** The room's `fallingPrice` rule (D-244): each wrong choice lowers a question's price. */
  fallingPrice?: true;
}

/** A final played SIGame's way (D-73). `order` holds, per turn, the seats that may take it
 *  — one, or several tied on score until the host settles which; `slot` is the turn now. */
export interface FinalState {
  roundIndex: number;
  seats: number[];
  order: number[][];
  slot: number;
  /** The themes struck since the last theme was played — back on the board for the next
   *  turn of striking when the room plays every final theme (D-145). */
  struck: number[];
  /** Whose turn each of them was struck on, by the theme's index; missing in a game saved
   *  before it was kept. */
  struckBy?: Record<number, number>;
}

/** A cell by its place on the current round's board. */
export interface Cell {
  themeIndex: number;
  questionIndex: number;
}

/** The board, as everyone at the table will see it: prices and which cells are still
 *  unplayed, never the questions themselves (those are read from the pack again, when a
 *  cell is picked — a later step). Nothing here is derived from who is sitting where. */
export function boardFrom(pack: Pack): BoardRound[] {
  return pack.rounds.map((round) => ({
    name: round.name,
    kind: round.kind,
    ...(round.comment ? { comment: round.comment } : {}),
    themes: round.themes.map((theme) => ({
      name: theme.name,
      ...(theme.comment ? { comment: theme.comment } : {}),
      // A final's themes are struck, not picked: order means nothing there (D-128).
      ...(theme.sequential && round.kind === 'normal' ? { sequential: true as const } : {}),
      questions: theme.questions.map((question) => ({ price: question.price, played: false })),
    })),
  }));
}

/** Whose turn it is when nobody has picked anything yet: the lowest-numbered occupied
 *  seat. Once a question can be answered, "whoever answered picks next" takes over — this
 *  rule only ever fires once, at the start of the game. */
function firstPicker(seatedSeats: number[]): number | null {
  return seatedSeats.length === 0 ? null : Math.min(...seatedSeats);
}

/** Builds the game the moment the host starts it. Called once; nothing here reruns for a
 *  room that is already playing. */
/** What the show says about the pack (D-74): its name, authors, date and comment, and every
 *  theme of the game in pack order. */
function introFrom(pack: Pack): PackIntro {
  return {
    name: pack.name,
    authors: pack.authors,
    ...(pack.date ? { date: pack.date } : {}),
    ...(pack.comment ? { comment: pack.comment } : {}),
    ...(pack.logo ? { logo: pack.logo } : {}),
    themes: pack.rounds.flatMap((round) => round.themes.map((theme) => theme.name)),
  };
}

export function startGameRecord(
  pack: Pack,
  seatedSeats: number[],
  {
    turnTaking = false,
    fallingPrice = false,
  }: { turnTaking?: boolean; fallingPrice?: boolean } = {},
): GameRecord {
  return {
    ...(turnTaking ? { turnTaking: true as const } : {}),
    ...(fallingPrice ? { fallingPrice: true as const } : {}),
    rounds: boardFrom(pack),
    roundIndex: 0,
    pickerSeat: firstPicker(seatedSeats),
    open: null,
    pausedSince: null,
    pausedFor: null,
    final: null,
    show: null,
    intro: introFrom(pack),
    pickDeadline: null,
  };
}

export function gameViewOf(game: GameRecord): GameView {
  return {
    rounds: game.rounds,
    roundIndex: game.roundIndex,
    pickerSeat: game.pickerSeat,
    open: game.open,
    pausedSince: game.pausedSince ?? null,
    pausedFor: game.pausedFor ?? null,
    final:
      game.final && game.final.roundIndex === game.roundIndex
        ? {
            seats: game.final.seats,
            strikers: game.final.order[game.final.slot] ?? [],
            struckBy: game.final.struckBy ?? {},
          }
        : null,
    show: game.show ?? null,
    intro: game.intro,
    pickDeadline: game.pickDeadline ?? null,
  };
}

/** The open question while it can still be played. Before it is shown (its theme and price
 *  still announced, D-77) and once it is decided — answered, run out of seats to try, or
 *  given up on — nothing about it moves except the host moving on (`showQuestion`,
 *  `closeQuestion`): no arming, buzzing, bidding, staking or verdict. */
export function liveQuestion(game: GameRecord): OpenQuestion | null {
  return game.open && !game.open.reveal && !game.open.announcing ? game.open : null;
}

export function boardCellOf(game: GameRecord, cell: Cell): BoardQuestion | undefined {
  return game.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
}

export function packQuestionOf(game: GameRecord, pack: Pack, cell: Cell): Question | undefined {
  return pack.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
}
