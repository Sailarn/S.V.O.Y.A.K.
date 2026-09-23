import type { BoardQuestion, BoardRound, GameView, OpenQuestion } from '@svoyak/protocol';
import type { Pack, Question } from '@svoyak/siq';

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
    themes: round.themes.map((theme) => ({
      name: theme.name,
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
export function startGameRecord(pack: Pack, seatedSeats: number[]): GameRecord {
  return {
    rounds: boardFrom(pack),
    roundIndex: 0,
    pickerSeat: firstPicker(seatedSeats),
    open: null,
    pausedSince: null,
  };
}

export function gameViewOf(game: GameRecord): GameView {
  return {
    rounds: game.rounds,
    roundIndex: game.roundIndex,
    pickerSeat: game.pickerSeat,
    open: game.open,
    pausedSince: game.pausedSince ?? null,
  };
}

/** The open question while it can still be played. Once it is decided — answered, run out
 *  of seats to try, or given up on — nothing about it moves again except the host moving
 *  on (`closeQuestion`): no arming, buzzing, bidding, staking or second verdict. */
export function liveQuestion(game: GameRecord): OpenQuestion | null {
  return game.open && !game.open.reveal ? game.open : null;
}

export function boardCellOf(game: GameRecord, cell: Cell): BoardQuestion | undefined {
  return game.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
}

export function packQuestionOf(game: GameRecord, pack: Pack, cell: Cell): Question | undefined {
  return pack.rounds[game.roundIndex]?.themes[cell.themeIndex]?.questions[cell.questionIndex];
}
